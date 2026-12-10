using System.Security.Cryptography;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Application.Payments;
using JyotishKalash.Application.Users;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Domain.Payments;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Consultations;

/// <summary>Consult tab: catalog, free slots, booking, my bookings, cancel and reschedule.</summary>
public sealed class ConsultationService(
    IAppDbContext db,
    ConsultationScheduler scheduler,
    IScheduleLock scheduleLock,
    IAuditLogger audit,
    RefundService refunds,
    INotificationEvents events)
{
    private const string BookingNumberAlphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

    public async Task<ConsultationCatalogDto> GetCatalogAsync(CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.GetPublicAstrologerAsync(cancellationToken);
        if (astrologer is null)
        {
            return new ConsultationCatalogDto(null, [], null);
        }

        var types = await db.ConsultationTypes.AsNoTracking()
            .Where(t => t.AstrologerId == astrologer.Id && t.IsActive)
            .OrderBy(t => t.SortOrder).ThenBy(t => t.DurationMinutes).ThenBy(t => t.Mode)
            .Select(t => new ConsultationTypeDto(t.Id, t.NameEn, t.NameHi, t.DurationMinutes, t.Mode, t.PricePaise))
            .ToListAsync(cancellationToken);
        var s = await scheduler.GetSettingsAsync(astrologer.Id, track: false, cancellationToken);

        return new ConsultationCatalogDto(
            new ConsultAstrologerDto(astrologer.Id, astrologer.DisplayNameEn, astrologer.DisplayNameHi, astrologer.BioEn, astrologer.BioHi, astrologer.PhotoUrl, [.. astrologer.Languages]),
            types,
            new BookingRulesDto(s.MinNoticeHours, s.MaxDaysAhead, s.HoldMinutes, s.CancelBeforeHours, s.RescheduleBeforeHours, s.MaxReschedules));
    }

    public async Task<IReadOnlyList<SlotDayDto>> GetSlotsAsync(SlotsQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var type = await FindBookableTypeAsync(query.TypeId, cancellationToken);
        var settings = await scheduler.GetSettingsAsync(type.AstrologerId, track: false, cancellationToken);
        var today = scheduler.Today;
        var from = query.From is { } f && f > today ? f : today;
        var lastBookable = today.AddDays(settings.MaxDaysAhead);
        var to = query.To is { } t && t < lastBookable ? t : lastBookable;
        if (to.DayNumber - from.DayNumber > 31)
        {
            to = from.AddDays(31);
        }

        if (to < from)
        {
            return [];
        }

        var request = await scheduler.BuildSlotRequestAsync(type.AstrologerId, type.DurationMinutes, from, to, settings, null, cancellationToken);
        return SlotEngine.Generate(request)
            .Select(d => new SlotDayDto(d.Key, d.Value.Select(s => new SlotDto(s.Start, s.End)).ToList()))
            .ToList();
    }

    /// <summary>
    /// Takes a slot: a <c>PendingPayment</c> hold for <c>HoldMinutes</c>, confirmed once paid
    /// (<see cref="ConsultationPaymentHandler"/>). A user's earlier unpaid hold is released.
    /// </summary>
    public async Task<MyBookingDto> CreateAsync(Guid userId, CreateBookingRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var type = await FindBookableTypeAsync(request.TypeId, cancellationToken);
        if (request.BirthProfileId is { } profileId
            && !await db.BirthProfiles.AnyAsync(p => p.Id == profileId && p.UserId == userId, cancellationToken))
        {
            throw new NotFoundException("Birth profile");
        }

        var startAt = request.StartAt.ToUniversalTime();
        var bookingId = await scheduleLock.RunExclusiveAsync(type.AstrologerId, async ct =>
        {
            await scheduler.ExpireLapsedHoldsAsync(type.AstrologerId, ct);
            var settings = await scheduler.GetSettingsAsync(type.AstrologerId, track: false, ct);
            var now = scheduler.Now;

            // Release my earlier unpaid hold first, so I can pick the same slot again. Rolled back if this booking fails.
            var earlierHolds = await db.ConsultationBookings
                .Where(b => b.UserId == userId && b.Status == BookingStatus.PendingPayment)
                .ToListAsync(ct);
            foreach (var hold in earlierHolds)
            {
                hold.Status = BookingStatus.Cancelled;
                hold.CancelledAt = now;
                hold.CancelledBy = "system";
                hold.CancelReason = "Replaced by a newer booking.";
            }

            if (earlierHolds.Count > 0)
            {
                await db.SaveChangesAsync(ct);
            }

            var date = SlotEngine.LocalDate(startAt, scheduler.Zone);
            var slotRequest = await scheduler.BuildSlotRequestAsync(type.AstrologerId, type.DurationMinutes, date, date, settings, null, ct);
            if (!SlotEngine.IsAvailable(slotRequest, startAt))
            {
                throw SlotUnavailable();
            }

            var booking = new ConsultationBooking
            {
                BookingNumber = NewBookingNumber(),
                UserId = userId,
                AstrologerId = type.AstrologerId,
                ConsultationTypeId = type.Id,
                BirthProfileId = request.BirthProfileId,
                StartAt = startAt,
                EndAt = startAt.AddMinutes(type.DurationMinutes),
                Mode = type.Mode,
                PricePaise = type.PricePaise,
                Status = BookingStatus.PendingPayment,
                HoldExpiresAt = now.AddMinutes(settings.HoldMinutes),
                Question = string.IsNullOrWhiteSpace(request.Question) ? null : request.Question.Trim(),
            };
            db.ConsultationBookings.Add(booking);
            audit.Record(ActorType.User, userId, "consultation.book", nameof(ConsultationBooking), booking.Id.ToString(),
                new { booking.BookingNumber, booking.StartAt, booking.Status, typeId = type.Id, booking.PricePaise });
            await SaveGuardingSlotAsync(ct);
            return booking.Id;
        }, cancellationToken);

        return await GetAsync(userId, bookingId, cancellationToken);
    }

    public async Task<PagedResult<MyBookingDto>> ListMineAsync(Guid userId, MyBookingsQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var now = scheduler.Now;
        var mine = db.ConsultationBookings.AsNoTracking().Where(b => b.UserId == userId);
        var filtered = query.Scope switch
        {
            MyBookingsScope.Upcoming => mine
                .Where(b => b.EndAt > now && (b.Status == BookingStatus.Confirmed || (b.Status == BookingStatus.PendingPayment && b.HoldExpiresAt > now)))
                .OrderBy(b => b.StartAt),
            MyBookingsScope.Past => mine
                .Where(b => b.Status == BookingStatus.Completed || b.Status == BookingStatus.NoShow || (b.Status == BookingStatus.Confirmed && b.EndAt <= now))
                .OrderByDescending(b => b.StartAt),
            _ => mine
                .Where(b => b.Status == BookingStatus.Cancelled || b.Status == BookingStatus.Expired || (b.Status == BookingStatus.PendingPayment && b.HoldExpiresAt <= now))
                .OrderByDescending(b => b.StartAt),
        };

        var total = await filtered.CountAsync(cancellationToken);
        var page = await filtered.Skip((query.Page - 1) * query.PageSize).Take(query.PageSize).ToListAsync(cancellationToken);
        return new PagedResult<MyBookingDto>(await ToDtosAsync(page, cancellationToken), query.Page, query.PageSize, total);
    }

    public async Task<MyBookingDto> GetAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        var booking = await db.ConsultationBookings.AsNoTracking().FirstOrDefaultAsync(b => b.Id == id && b.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Booking");
        return (await ToDtosAsync([booking], cancellationToken))[0];
    }

    /// <summary>
    /// An unpaid hold can always be cancelled; a confirmed booking only up to <c>CancelBeforeHours</c> before it starts,
    /// and is then refunded in full automatically (owner decision 2026-12-09).
    /// </summary>
    public async Task<MyBookingDto> CancelAsync(Guid userId, Guid id, CancelBookingRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var booking = await db.ConsultationBookings.FirstOrDefaultAsync(b => b.Id == id && b.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Booking");
        var settings = await scheduler.GetSettingsAsync(booking.AstrologerId, track: false, cancellationToken);
        var now = scheduler.Now;

        if (!booking.OccupiesSlotAt(now))
        {
            throw new ConflictException("consultation.not_cancellable", "This booking can no longer be cancelled.");
        }

        if (booking.Status == BookingStatus.Confirmed && now > booking.StartAt.AddHours(-settings.CancelBeforeHours))
        {
            throw new ConflictException("consultation.cancel_window_closed",
                $"Bookings can be cancelled only up to {settings.CancelBeforeHours} hours before the start.");
        }

        var previous = booking.Status;
        booking.Status = BookingStatus.Cancelled;
        booking.CancelledAt = now;
        booking.CancelledBy = "user";
        booking.CancelReason = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim();
        booking.HoldExpiresAt = null;
        audit.Record(ActorType.User, userId, "consultation.cancel", nameof(ConsultationBooking), booking.Id.ToString(), new { previous });
        await db.SaveChangesAsync(cancellationToken);
        await refunds.RefundPurposeAsync(PaymentPurposeType.Consultation, booking.Id, "Cancelled by the user.", ActorType.User, userId, cancellationToken);
        if (previous == BookingStatus.Confirmed)
        {
            // An unpaid hold the user lets go of is not worth a notification.
            await events.BookingCancelledAsync(id, byAstrologer: false, cancellationToken);
        }

        return await GetAsync(userId, id, cancellationToken);
    }

    /// <summary>Moves a confirmed booking to another free slot, up to <c>RescheduleBeforeHours</c> before it starts and at most <c>MaxReschedules</c> times.</summary>
    public async Task<MyBookingDto> RescheduleAsync(Guid userId, Guid id, RescheduleBookingRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var existing = await db.ConsultationBookings.AsNoTracking().FirstOrDefaultAsync(b => b.Id == id && b.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Booking");
        var newStart = request.StartAt.ToUniversalTime();

        await scheduleLock.RunExclusiveAsync(existing.AstrologerId, async ct =>
        {
            var booking = await db.ConsultationBookings.FirstAsync(b => b.Id == id, ct);
            var settings = await scheduler.GetSettingsAsync(booking.AstrologerId, track: false, ct);
            var now = scheduler.Now;

            if (booking.Status != BookingStatus.Confirmed || booking.EndAt <= now)
            {
                throw new ConflictException("consultation.not_reschedulable", "Only a confirmed upcoming booking can be rescheduled.");
            }

            if (booking.RescheduleCount >= settings.MaxReschedules)
            {
                throw new ConflictException("consultation.reschedule_limit",
                    settings.MaxReschedules == 0
                        ? "Bookings cannot be rescheduled."
                        : $"A booking can be rescheduled at most {settings.MaxReschedules} time(s).");
            }

            if (now > booking.StartAt.AddHours(-settings.RescheduleBeforeHours))
            {
                throw new ConflictException("consultation.reschedule_window_closed",
                    $"Bookings can be rescheduled only up to {settings.RescheduleBeforeHours} hours before the start.");
            }

            if (newStart == booking.StartAt)
            {
                throw new ConflictException("consultation.same_slot", "Choose a different time.");
            }

            var duration = (int)(booking.EndAt - booking.StartAt).TotalMinutes;
            var date = SlotEngine.LocalDate(newStart, scheduler.Zone);
            var slotRequest = await scheduler.BuildSlotRequestAsync(booking.AstrologerId, duration, date, date, settings, booking.Id, ct);
            if (!SlotEngine.IsAvailable(slotRequest, newStart))
            {
                throw SlotUnavailable();
            }

            var from = booking.StartAt;
            booking.StartAt = newStart;
            booking.EndAt = newStart.AddMinutes(duration);
            booking.RescheduleCount++;
            audit.Record(ActorType.User, userId, "consultation.reschedule", nameof(ConsultationBooking), booking.Id.ToString(), new { from, to = newStart });
            await SaveGuardingSlotAsync(ct);
            return true;
        }, cancellationToken);

        await events.BookingRescheduledAsync(id, cancellationToken);
        return await GetAsync(userId, id, cancellationToken);
    }

    /// <summary>Called by the hold-expiry job.</summary>
    public Task<int> ExpireHoldsAsync(CancellationToken cancellationToken) => scheduler.ExpireLapsedHoldsAsync(null, cancellationToken);

    private async Task<ConsultationType> FindBookableTypeAsync(Guid typeId, CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.GetPublicAstrologerAsync(cancellationToken);
        return await db.ConsultationTypes.AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == typeId && t.IsActive && astrologer != null && t.AstrologerId == astrologer.Id, cancellationToken)
            ?? throw new NotFoundException("Consultation type");
    }

    private async Task SaveGuardingSlotAsync(CancellationToken cancellationToken)
    {
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            // The unique (astrologer, start) index caught a booking the lock did not (e.g. another app instance without the lock).
            throw SlotUnavailable();
        }
    }

    private static ConflictException SlotUnavailable() =>
        new("consultation.slot_unavailable", "This slot is no longer available. Please choose another time.");

    private static string NewBookingNumber() => "C-" + RandomNumberGenerator.GetString(BookingNumberAlphabet, 6);

    private async Task<IReadOnlyList<MyBookingDto>> ToDtosAsync(List<ConsultationBooking> bookings, CancellationToken cancellationToken)
    {
        if (bookings.Count == 0)
        {
            return [];
        }

        var typeIds = bookings.Select(b => b.ConsultationTypeId).Distinct().ToList();
        var types = await db.ConsultationTypes.IgnoreQueryFilters().AsNoTracking().Where(t => typeIds.Contains(t.Id)).ToDictionaryAsync(t => t.Id, cancellationToken);
        var profileIds = bookings.Where(b => b.BirthProfileId != null).Select(b => b.BirthProfileId!.Value).Distinct().ToList();
        var profiles = await db.BirthProfiles.AsNoTracking().Where(p => profileIds.Contains(p.Id)).ToDictionaryAsync(p => p.Id, cancellationToken);
        var astrologerIds = bookings.Select(b => b.AstrologerId).Distinct().ToList();
        var astrologers = await db.Astrologers.AsNoTracking().Where(a => astrologerIds.Contains(a.Id)).ToDictionaryAsync(a => a.Id, cancellationToken);
        var settings = new Dictionary<Guid, BookingSettings>();
        foreach (var astrologerId in astrologerIds)
        {
            settings[astrologerId] = await scheduler.GetSettingsAsync(astrologerId, track: false, cancellationToken);
        }

        var payments = await PurposePayments.GetAsync(db, PaymentPurposeType.Consultation, bookings.Select(b => b.Id).ToList(), cancellationToken);
        var now = scheduler.Now;
        return bookings.Select(b =>
        {
            var type = types[b.ConsultationTypeId];
            var s = settings[b.AstrologerId];
            var astrologer = astrologers[b.AstrologerId];
            var cancelUntil = b.StartAt.AddHours(-s.CancelBeforeHours);
            var rescheduleUntil = b.StartAt.AddHours(-s.RescheduleBeforeHours);
            var confirmed = b.Status == BookingStatus.Confirmed;
            var holdLive = b.Status == BookingStatus.PendingPayment && b.HoldExpiresAt > now;
            var reschedulesLeft = Math.Max(0, s.MaxReschedules - b.RescheduleCount);
            var status = b.Status == BookingStatus.PendingPayment && !holdLive ? BookingStatus.Expired : b.Status;

            return new MyBookingDto(
                b.Id,
                b.BookingNumber,
                new BookingTypeDto(type.Id, type.NameEn, type.NameHi, (int)(b.EndAt - b.StartAt).TotalMinutes),
                b.Mode,
                scheduler.InZone(b.StartAt),
                scheduler.InZone(b.EndAt),
                b.PricePaise,
                status,
                b.Question,
                b.BirthProfileId is { } pid && profiles.TryGetValue(pid, out var p) ? new BookingProfileDto(p.Id, p.Name, p.Label) : null,
                astrologer.DisplayNameEn,
                astrologer.DisplayNameHi,
                confirmed ? b.MeetLink : null,
                scheduler.InZone(b.StartAt.AddMinutes(-ConsultationScheduler.JoinOpensMinutesBefore)),
                holdLive ? scheduler.InZone(b.HoldExpiresAt!.Value) : null,
                holdLive || (confirmed && now <= cancelUntil),
                scheduler.InZone(cancelUntil),
                confirmed && now <= rescheduleUntil && reschedulesLeft > 0,
                scheduler.InZone(rescheduleUntil),
                reschedulesLeft,
                b.CancelledAt is { } c ? scheduler.InZone(c) : null,
                b.CancelReason,
                scheduler.InZone(b.CreatedAt),
                payments.GetValueOrDefault(b.Id));
        }).ToList();
    }
}
