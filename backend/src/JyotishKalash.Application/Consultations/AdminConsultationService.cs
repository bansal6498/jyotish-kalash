using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Application.Payments;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Consultations;

/// <summary>
/// Admin side of consultations: types and prices, weekly availability, blocked periods, booking rules and bookings.
/// Astrologer admins manage their own calendar; the owner manages the (first) astrologer's. Every change is audited.
/// </summary>
public sealed class AdminConsultationService(IAppDbContext db, ConsultationScheduler scheduler, IAuditLogger audit, RefundService refunds, INotificationEvents events)
{
    // ---------- Types ----------

    public async Task<IReadOnlyList<AdminConsultationTypeDto>> ListTypesAsync(Guid? astrologerId, CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        return await db.ConsultationTypes.AsNoTracking()
            .Where(t => t.AstrologerId == astrologer)
            .OrderBy(t => t.SortOrder).ThenBy(t => t.DurationMinutes).ThenBy(t => t.Mode)
            .Select(t => ToDto(t))
            .ToListAsync(cancellationToken);
    }

    public async Task<AdminConsultationTypeDto> CreateTypeAsync(Guid adminId, Guid? astrologerId, SaveConsultationTypeRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var type = new ConsultationType { AstrologerId = astrologer, NameEn = string.Empty, NameHi = string.Empty };
        Apply(type, request);
        db.ConsultationTypes.Add(type);
        audit.Record(ActorType.Admin, adminId, "consultation_type.create", nameof(ConsultationType), type.Id.ToString(), ToDto(type));
        await db.SaveChangesAsync(cancellationToken);
        return ToDto(type);
    }

    public async Task<AdminConsultationTypeDto> UpdateTypeAsync(Guid adminId, Guid? astrologerId, Guid id, SaveConsultationTypeRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var type = await FindTypeAsync(astrologerId, id, cancellationToken);
        var before = ToDto(type);
        Apply(type, request);
        audit.Record(ActorType.Admin, adminId, "consultation_type.update", nameof(ConsultationType), type.Id.ToString(), new { before, after = ToDto(type) });
        await db.SaveChangesAsync(cancellationToken);
        return ToDto(type);
    }

    /// <summary>Removes a type from the app and the admin list. Existing bookings keep it (soft delete).</summary>
    public async Task DeleteTypeAsync(Guid adminId, Guid? astrologerId, Guid id, CancellationToken cancellationToken)
    {
        var type = await FindTypeAsync(astrologerId, id, cancellationToken);
        // Soft delete by hand: Remove() would make EF try to orphan tracked bookings of this type.
        type.IsActive = false;
        type.IsDeleted = true;
        type.DeletedAt = scheduler.Now;
        audit.Record(ActorType.Admin, adminId, "consultation_type.delete", nameof(ConsultationType), type.Id.ToString(), ToDto(type));
        await db.SaveChangesAsync(cancellationToken);
    }

    // ---------- Availability ----------

    public async Task<IReadOnlyList<AvailabilityWindowDto>> GetAvailabilityAsync(Guid? astrologerId, CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var rules = await db.AvailabilityRules.AsNoTracking().Where(r => r.AstrologerId == astrologer).ToListAsync(cancellationToken);
        return Sort(rules.Select(r => new AvailabilityWindowDto(r.DayOfWeek, r.StartTime, r.EndTime, r.IsActive)));
    }

    /// <summary>Replaces the weekly schedule. Takes effect for new slot lists at once; existing bookings stay.</summary>
    public async Task<IReadOnlyList<AvailabilityWindowDto>> SaveAvailabilityAsync(Guid adminId, Guid? astrologerId, SaveAvailabilityRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var existing = await db.AvailabilityRules.Where(r => r.AstrologerId == astrologer).ToListAsync(cancellationToken);
        var before = Sort(existing.Select(r => new AvailabilityWindowDto(r.DayOfWeek, r.StartTime, r.EndTime, r.IsActive)));
        db.AvailabilityRules.RemoveRange(existing);
        foreach (var w in request.Windows)
        {
            db.AvailabilityRules.Add(new AvailabilityRule
            {
                AstrologerId = astrologer,
                DayOfWeek = w.DayOfWeek,
                StartTime = w.StartTime,
                EndTime = w.EndTime,
                IsActive = w.IsActive,
            });
        }

        var after = Sort(request.Windows);
        audit.Record(ActorType.Admin, adminId, "availability.save", nameof(AvailabilityRule), astrologer.ToString(), new { before, after });
        await db.SaveChangesAsync(cancellationToken);
        return after;
    }

    // ---------- Blocked periods ----------

    public async Task<IReadOnlyList<BlockedPeriodDto>> ListBlockedAsync(Guid? astrologerId, BlockedPeriodsQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var from = SlotEngine.ToInstant(query.From ?? scheduler.Today, TimeOnly.MinValue, scheduler.Zone);
        var to = query.To is { } t ? SlotEngine.ToInstant(t.AddDays(1), TimeOnly.MinValue, scheduler.Zone) : DateTimeOffset.MaxValue;
        var rows = await db.BlockedPeriods.AsNoTracking()
            .Where(b => b.AstrologerId == astrologer && b.EndAt > from && b.StartAt < to)
            .OrderBy(b => b.StartAt)
            .ToListAsync(cancellationToken);
        return rows.Select(ToDto).ToList();
    }

    public async Task<BlockedPeriodCreatedDto> CreateBlockedAsync(Guid adminId, Guid? astrologerId, CreateBlockedPeriodRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var period = new BlockedPeriod
        {
            AstrologerId = astrologer,
            StartAt = request.StartAt.ToUniversalTime(),
            EndAt = request.EndAt.ToUniversalTime(),
            Reason = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim(),
        };
        db.BlockedPeriods.Add(period);
        audit.Record(ActorType.Admin, adminId, "blocked_period.create", nameof(BlockedPeriod), period.Id.ToString(),
            new { period.StartAt, period.EndAt, period.Reason });
        await db.SaveChangesAsync(cancellationToken);

        var now = scheduler.Now;
        var overlapping = await BookingsWithUsers(db.ConsultationBookings.AsNoTracking()
                .Where(b => b.AstrologerId == astrologer && b.StartAt < period.EndAt && b.EndAt > period.StartAt
                    && (b.Status == BookingStatus.Confirmed || (b.Status == BookingStatus.PendingPayment && b.HoldExpiresAt > now))))
            .ToListAsync(cancellationToken);
        return new BlockedPeriodCreatedDto(ToDto(period), overlapping.OrderBy(r => r.Booking.StartAt).Select(ToListItem).ToList());
    }

    public async Task DeleteBlockedAsync(Guid adminId, Guid? astrologerId, Guid id, CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var period = await db.BlockedPeriods.FirstOrDefaultAsync(b => b.Id == id && b.AstrologerId == astrologer, cancellationToken)
            ?? throw new NotFoundException("Blocked period");
        db.BlockedPeriods.Remove(period);
        audit.Record(ActorType.Admin, adminId, "blocked_period.delete", nameof(BlockedPeriod), period.Id.ToString(),
            new { period.StartAt, period.EndAt, period.Reason });
        await db.SaveChangesAsync(cancellationToken);
    }

    // ---------- Settings ----------

    public async Task<BookingSettingsDto> GetSettingsAsync(Guid? astrologerId, CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        return ToDto(await scheduler.GetSettingsAsync(astrologer, track: false, cancellationToken));
    }

    /// <summary>Saves the rules. New rules apply to slot lists and to cancel/reschedule checks from now on.</summary>
    public async Task<BookingSettingsDto> SaveSettingsAsync(Guid adminId, Guid? astrologerId, BookingSettingsDto request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var settings = await scheduler.GetSettingsAsync(astrologer, track: true, cancellationToken);
        var before = ToDto(settings);
        settings.BufferMinutes = request.BufferMinutes;
        settings.MinNoticeHours = request.MinNoticeHours;
        settings.MaxDaysAhead = request.MaxDaysAhead;
        settings.HoldMinutes = request.HoldMinutes;
        settings.CancelBeforeHours = request.CancelBeforeHours;
        settings.RescheduleBeforeHours = request.RescheduleBeforeHours;
        settings.MaxReschedules = request.MaxReschedules;
        settings.LatePaymentPolicy = request.LatePaymentPolicy;
        audit.Record(ActorType.Admin, adminId, "booking_settings.update", nameof(BookingSettings), settings.Id.ToString(), new { before, after = request });
        await db.SaveChangesAsync(cancellationToken);
        return ToDto(settings);
    }

    // ---------- Bookings ----------

    public async Task<PagedResult<AdminBookingListItem>> ListBookingsAsync(Guid? astrologerId, AdminBookingsQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var bookings = db.ConsultationBookings.AsNoTracking().Where(b => b.AstrologerId == astrologer);
        if (query.From is { } from)
        {
            var start = SlotEngine.ToInstant(from, TimeOnly.MinValue, scheduler.Zone);
            bookings = bookings.Where(b => b.StartAt >= start);
        }

        if (query.To is { } to)
        {
            var end = SlotEngine.ToInstant(to.AddDays(1), TimeOnly.MinValue, scheduler.Zone);
            bookings = bookings.Where(b => b.StartAt < end);
        }

        if (query.Status is { } status)
        {
            bookings = bookings.Where(b => b.Status == status);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var search = query.Search.Trim();
            var digits = new string(search.Where(char.IsDigit).ToArray());
            var users = db.Users.IgnoreQueryFilters();
            bookings = bookings.Where(b => b.BookingNumber.Contains(search)
                || users.Any(u => u.Id == b.UserId && ((u.Name != null && u.Name.Contains(search)) || (digits.Length >= 4 && u.PhoneNumber.Contains(digits)))));
        }

        var total = await bookings.CountAsync(cancellationToken);
        var page = await BookingsWithUsers(bookings.OrderByDescending(b => b.StartAt).Skip((query.Page - 1) * query.PageSize).Take(query.PageSize))
            .ToListAsync(cancellationToken);
        return new PagedResult<AdminBookingListItem>(page.OrderByDescending(r => r.Booking.StartAt).Select(ToListItem).ToList(), query.Page, query.PageSize, total);
    }

    /// <summary>Calendar: every booking that holds time in the range (confirmed, live holds, completed, no-show).</summary>
    public async Task<IReadOnlyList<AdminBookingListItem>> CalendarAsync(Guid? astrologerId, AdminCalendarQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var start = SlotEngine.ToInstant(query.From, TimeOnly.MinValue, scheduler.Zone);
        var end = SlotEngine.ToInstant(query.To.AddDays(1), TimeOnly.MinValue, scheduler.Zone);
        var now = scheduler.Now;
        var rows = await BookingsWithUsers(db.ConsultationBookings.AsNoTracking()
                .Where(b => b.AstrologerId == astrologer && b.StartAt >= start && b.StartAt < end
                    && (b.Status == BookingStatus.Confirmed || b.Status == BookingStatus.Completed || b.Status == BookingStatus.NoShow
                        || (b.Status == BookingStatus.PendingPayment && b.HoldExpiresAt > now))))
            .ToListAsync(cancellationToken);
        return rows.OrderBy(r => r.Booking.StartAt).Select(ToListItem).ToList();
    }

    public async Task<AdminBookingDetail> GetBookingAsync(Guid? astrologerId, Guid id, CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var row = await BookingsWithUsers(db.ConsultationBookings.AsNoTracking().Where(b => b.Id == id && b.AstrologerId == astrologer))
            .FirstOrDefaultAsync(cancellationToken) ?? throw new NotFoundException("Booking");
        var b = row.Booking;

        AdminBookingProfileDto? profile = null;
        if (b.BirthProfileId is { } profileId
            && await db.BirthProfiles.AsNoTracking().FirstOrDefaultAsync(p => p.Id == profileId, cancellationToken) is { } p)
        {
            var chartJson = await db.Charts.AsNoTracking().Where(c => c.BirthProfileId == p.Id).Select(c => c.ResultJson).FirstOrDefaultAsync(cancellationToken);
            profile = new AdminBookingProfileDto(p.Id, p.Name, p.Label, p.BirthDateLocal, p.BirthTimeLocal, p.PlaceName, Summarize(chartJson));
        }

        return new AdminBookingDetail(
            ToListItem(row), row.User.Email, b.Question, profile, b.MeetLink, b.AdminNotes,
            b.HoldExpiresAt is { } h ? scheduler.InZone(h) : null,
            b.RescheduleCount,
            b.CancelledAt is { } c ? scheduler.InZone(c) : null,
            b.CancelReason, b.CancelledBy,
            b.CompletedAt is { } done ? scheduler.InZone(done) : null,
            scheduler.InZone(b.CreatedAt),
            (await PurposePayments.GetAsync(db, PaymentPurposeType.Consultation, [b.Id], cancellationToken)).GetValueOrDefault(b.Id));
    }

    /// <summary>
    /// Sets or clears the Meet link of a pending or confirmed booking. The user sees it once confirmed, and is told when a
    /// confirmed booking gets a new link (a link set before payment is announced with the confirmation).
    /// </summary>
    public async Task<AdminBookingDetail> SetMeetLinkAsync(Guid adminId, Guid? astrologerId, Guid id, SetMeetLinkRequest request, CancellationToken cancellationToken)
    {
        var tellUser = false;
        var detail = await ChangeAsync(adminId, astrologerId, id, "consultation.meet_link", booking =>
        {
            ArgumentNullException.ThrowIfNull(request);
            if (booking.Status is not (BookingStatus.PendingPayment or BookingStatus.Confirmed))
            {
                throw new ConflictException("consultation.closed", "This booking is closed.");
            }

            var before = booking.MeetLink;
            booking.MeetLink = string.IsNullOrWhiteSpace(request.MeetLink) ? null : request.MeetLink.Trim();
            tellUser = booking.Status == BookingStatus.Confirmed && booking.MeetLink is not null && booking.MeetLink != before;
            return new { set = booking.MeetLink != null };
        }, cancellationToken);

        if (tellUser)
        {
            await events.MeetLinkAddedAsync(id, cancellationToken);
        }

        return detail;
    }

    public Task<AdminBookingDetail> SetNotesAsync(Guid adminId, Guid? astrologerId, Guid id, SetAdminNotesRequest request, CancellationToken cancellationToken) =>
        ChangeAsync(adminId, astrologerId, id, "consultation.notes", booking =>
        {
            ArgumentNullException.ThrowIfNull(request);
            booking.AdminNotes = string.IsNullOrWhiteSpace(request.AdminNotes) ? null : request.AdminNotes.Trim();
            return null;
        }, cancellationToken);

    /// <summary>Marks a confirmed booking completed, once it has started.</summary>
    public Task<AdminBookingDetail> CompleteAsync(Guid adminId, Guid? astrologerId, Guid id, CancellationToken cancellationToken) =>
        CloseAsync(adminId, astrologerId, id, BookingStatus.Completed, "consultation.complete", cancellationToken);

    /// <summary>Marks a confirmed booking as no-show, once it has started.</summary>
    public Task<AdminBookingDetail> NoShowAsync(Guid adminId, Guid? astrologerId, Guid id, CancellationToken cancellationToken) =>
        CloseAsync(adminId, astrologerId, id, BookingStatus.NoShow, "consultation.no_show", cancellationToken);

    /// <summary>
    /// Cancels a pending or confirmed booking at any time, with a reason shown to the user. A paid booking is refunded in
    /// full automatically (owner decision 2026-12-09).
    /// </summary>
    public async Task<AdminBookingDetail> CancelAsync(Guid adminId, Guid? astrologerId, Guid id, AdminCancelBookingRequest request, CancellationToken cancellationToken)
    {
        var wasConfirmed = await db.ConsultationBookings.AsNoTracking().AnyAsync(b => b.Id == id && b.Status == BookingStatus.Confirmed, cancellationToken);
        await CancelBookingAsync(adminId, astrologerId, id, request, cancellationToken);
        await refunds.RefundPurposeAsync(PaymentPurposeType.Consultation, id, "Cancelled by the astrologer.", ActorType.Admin, adminId, cancellationToken);
        if (wasConfirmed)
        {
            await events.BookingCancelledAsync(id, byAstrologer: true, cancellationToken);
        }

        return await GetBookingAsync(astrologerId, id, cancellationToken);
    }

    private Task<AdminBookingDetail> CancelBookingAsync(Guid adminId, Guid? astrologerId, Guid id, AdminCancelBookingRequest request, CancellationToken cancellationToken) =>
        ChangeAsync(adminId, astrologerId, id, "consultation.admin_cancel", booking =>
        {
            ArgumentNullException.ThrowIfNull(request);
            if (booking.Status is not (BookingStatus.PendingPayment or BookingStatus.Confirmed))
            {
                throw new ConflictException("consultation.not_cancellable", "Only pending or confirmed bookings can be cancelled.");
            }

            var previous = booking.Status;
            booking.Status = BookingStatus.Cancelled;
            booking.CancelledAt = scheduler.Now;
            booking.CancelledBy = "admin";
            booking.CancelReason = request.Reason.Trim();
            booking.HoldExpiresAt = null;
            return new { previous, reason = booking.CancelReason };
        }, cancellationToken);

    private Task<AdminBookingDetail> CloseAsync(Guid adminId, Guid? astrologerId, Guid id, BookingStatus status, string action, CancellationToken cancellationToken) =>
        ChangeAsync(adminId, astrologerId, id, action, booking =>
        {
            if (booking.Status != BookingStatus.Confirmed)
            {
                throw new ConflictException("consultation.not_confirmed", "Only confirmed bookings can be marked completed or no-show.");
            }

            if (scheduler.Now < booking.StartAt)
            {
                throw new ConflictException("consultation.not_started", "The consultation has not started yet.");
            }

            booking.Status = status;
            booking.CompletedAt = scheduler.Now;
            return null;
        }, cancellationToken);

    private async Task<AdminBookingDetail> ChangeAsync(Guid adminId, Guid? astrologerId, Guid id, string action, Func<ConsultationBooking, object?> change, CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var booking = await db.ConsultationBookings.FirstOrDefaultAsync(b => b.Id == id && b.AstrologerId == astrologer, cancellationToken)
            ?? throw new NotFoundException("Booking");
        var data = change(booking);
        audit.Record(ActorType.Admin, adminId, action, nameof(ConsultationBooking), booking.Id.ToString(), data);
        await db.SaveChangesAsync(cancellationToken);
        return await GetBookingAsync(astrologerId, id, cancellationToken);
    }

    // ---------- Mapping ----------

    private sealed record BookingRow(ConsultationBooking Booking, User User, ConsultationType Type);

    private IQueryable<BookingRow> BookingsWithUsers(IQueryable<ConsultationBooking> bookings) =>
        from b in bookings
        join u in db.Users.IgnoreQueryFilters() on b.UserId equals u.Id
        join t in db.ConsultationTypes.IgnoreQueryFilters() on b.ConsultationTypeId equals t.Id
        select new BookingRow(b, u, t);

    private AdminBookingListItem ToListItem(BookingRow r)
    {
        var b = r.Booking;
        var expired = b.Status == BookingStatus.PendingPayment && b.HoldExpiresAt <= scheduler.Now;
        return new AdminBookingListItem(
            b.Id, b.BookingNumber, b.UserId, r.User.Name, r.User.PhoneNumber, r.Type.NameEn, r.Type.NameHi, b.Mode,
            scheduler.InZone(b.StartAt), scheduler.InZone(b.EndAt), b.PricePaise,
            expired ? BookingStatus.Expired : b.Status, b.MeetLink != null);
    }

    private static BookingKundliSummary? Summarize(string? chartJson)
    {
        if (chartJson is null)
        {
            return null;
        }

        try
        {
            var chart = AstroJson.Deserialize<ChartResult>(chartJson);
            return new BookingKundliSummary(Camel(chart.Lagna.Sign), Camel(chart.MoonSign), Camel(chart.MoonNakshatra), chart.MoonPada, chart.Manglik.IsManglik);
        }
        catch (System.Text.Json.JsonException)
        {
            return null;
        }
    }

    private static string Camel<T>(T value)
        where T : struct, Enum
    {
        var name = value.ToString();
        return char.ToLowerInvariant(name[0]) + name[1..];
    }

    private static void Apply(ConsultationType type, SaveConsultationTypeRequest request)
    {
        type.NameEn = request.NameEn.Trim();
        type.NameHi = request.NameHi.Trim();
        type.DurationMinutes = request.DurationMinutes;
        type.Mode = request.Mode;
        type.PricePaise = request.PricePaise;
        type.IsActive = request.IsActive;
        type.SortOrder = request.SortOrder;
    }

    private async Task<ConsultationType> FindTypeAsync(Guid? astrologerId, Guid id, CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        return await db.ConsultationTypes.FirstOrDefaultAsync(t => t.Id == id && t.AstrologerId == astrologer, cancellationToken)
            ?? throw new NotFoundException("Consultation type");
    }

    private static List<AvailabilityWindowDto> Sort(IEnumerable<AvailabilityWindowDto> windows) =>
        windows.OrderBy(w => ((int)w.DayOfWeek + 6) % 7).ThenBy(w => w.StartTime).ToList();

    private static AdminConsultationTypeDto ToDto(ConsultationType t) =>
        new(t.Id, t.NameEn, t.NameHi, t.DurationMinutes, t.Mode, t.PricePaise, t.IsActive, t.SortOrder);

    private BlockedPeriodDto ToDto(BlockedPeriod b) => new(b.Id, scheduler.InZone(b.StartAt), scheduler.InZone(b.EndAt), b.Reason);

    private static BookingSettingsDto ToDto(BookingSettings s) =>
        new(s.BufferMinutes, s.MinNoticeHours, s.MaxDaysAhead, s.HoldMinutes, s.CancelBeforeHours, s.RescheduleBeforeHours, s.MaxReschedules, s.LatePaymentPolicy);
}
