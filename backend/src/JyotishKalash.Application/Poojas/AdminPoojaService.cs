using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Poojas;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Application.Poojas;

/// <summary>
/// Admin side of poojas: the catalogue (both languages, places with prices, advance and cancellation fee), bookings
/// waiting for a muhurat date and the schedule by date, setting the date, completing (an unpaid balance needs an audited
/// reason), cancel + refund, notes and the certificate. Every change is audited.
/// </summary>
public sealed class AdminPoojaService(
    IAppDbContext db,
    ConsultationScheduler scheduler,
    PoojaService poojas,
    IAuditLogger audit,
    INotificationEvents events,
    IOptions<PoojaOptions> options,
    TimeProvider timeProvider)
{
    // ---------- Catalogue ----------

    public async Task<IReadOnlyList<AdminPoojaDto>> ListAsync(Guid? astrologerId, CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var list = await db.Poojas.AsNoTracking().Include(p => p.Places)
            .Where(p => p.AstrologerId == astrologer)
            .OrderBy(p => p.SortOrder).ThenBy(p => p.NameEn)
            .ToListAsync(cancellationToken);
        var open = await OpenCountsAsync(list.Select(p => p.Id).ToList(), cancellationToken);
        return list.Select(p => ToDto(p, open.GetValueOrDefault(p.Id))).ToList();
    }

    public async Task<AdminPoojaDto> GetAsync(Guid? astrologerId, Guid id, CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var pooja = await db.Poojas.AsNoTracking().Include(p => p.Places).FirstOrDefaultAsync(p => p.Id == id && p.AstrologerId == astrologer, cancellationToken)
            ?? throw new NotFoundException("Pooja");
        var open = await OpenCountsAsync([id], cancellationToken);
        return ToDto(pooja, open.GetValueOrDefault(id));
    }

    public async Task<AdminPoojaDto> CreateAsync(Guid adminId, Guid? astrologerId, SavePoojaRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        if (request.Places.Any(p => p.Id is not null))
        {
            throw new AppException(400, "pooja.place_unknown", "A new pooja has only new places.");
        }

        var pooja = new Pooja { AstrologerId = astrologer, NameEn = string.Empty, NameHi = string.Empty };
        Apply(pooja, request);
        db.Poojas.Add(pooja);
        audit.Record(ActorType.Admin, adminId, "pooja.create", nameof(Pooja), pooja.Id.ToString(), request);
        await db.SaveChangesAsync(cancellationToken);
        return await GetAsync(astrologerId, pooja.Id, cancellationToken);
    }

    /// <summary>Changes a pooja. Bookings already made keep their price, place names and cancellation fee.</summary>
    public async Task<AdminPoojaDto> UpdateAsync(Guid adminId, Guid? astrologerId, Guid id, SavePoojaRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var pooja = await db.Poojas.Include(p => p.Places).FirstOrDefaultAsync(p => p.Id == id && p.AstrologerId == astrologer, cancellationToken)
            ?? throw new NotFoundException("Pooja");
        if (request.Places.Any(p => p.Id is { } placeId && pooja.Places.All(x => x.Id != placeId)))
        {
            throw new AppException(400, "pooja.place_unknown", "A place does not belong to this pooja.");
        }

        Apply(pooja, request);
        audit.Record(ActorType.Admin, adminId, "pooja.update", nameof(Pooja), pooja.Id.ToString(), request);
        await db.SaveChangesAsync(cancellationToken);
        return await GetAsync(astrologerId, id, cancellationToken);
    }

    // ---------- Bookings ----------

    public async Task<PagedResult<AdminPoojaBookingListItem>> ListBookingsAsync(Guid? astrologerId, AdminPoojaBookingsQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var list = db.PoojaBookings.AsNoTracking().Where(b => b.AstrologerId == astrologer);
        if (query.Status is { } status)
        {
            list = list.Where(b => b.Status == status);
        }
        else
        {
            list = list.Where(b => b.Status != PoojaBookingStatus.PendingPayment && b.Status != PoojaBookingStatus.Expired);
        }

        if (!string.IsNullOrWhiteSpace(query.Q))
        {
            var q = query.Q.Trim();
            list = list.Where(b => b.BookingNumber.Contains(q)
                || db.Users.Any(u => u.Id == b.UserId && ((u.Name != null && u.Name.Contains(q)) || u.PhoneNumber.Contains(q))));
        }

        IOrderedQueryable<PoojaBooking> ordered;
        switch (query.View)
        {
            case "awaitingDate":
                list = list.Where(b => b.PoojaDate == null && (b.Status == PoojaBookingStatus.AdvancePaid || b.Status == PoojaBookingStatus.FullyPaid));
                ordered = list.OrderBy(b => b.PreferredDate == null).ThenBy(b => b.PreferredDate).ThenBy(b => b.PaidAt);
                break;
            case "schedule":
                list = list.Where(b => b.PoojaDate != null);
                if (query.From is { } from)
                {
                    list = list.Where(b => b.PoojaDate >= from);
                }

                if (query.To is { } to)
                {
                    list = list.Where(b => b.PoojaDate <= to);
                }

                ordered = list.OrderBy(b => b.PoojaDate).ThenBy(b => b.PoojaNameEnSnapshot);
                break;
            default:
                ordered = list.OrderByDescending(b => b.PaidAt ?? b.CreatedAt);
                break;
        }

        var total = await ordered.CountAsync(cancellationToken);
        var rows = await ordered
            .Skip((query.Page - 1) * query.PageSize).Take(query.PageSize)
            .Select(b => new
            {
                Booking = b,
                UserName = db.Users.IgnoreQueryFilters().Where(u => u.Id == b.UserId).Select(u => u.Name).FirstOrDefault(),
            })
            .ToListAsync(cancellationToken);
        var items = rows.Select(r => new AdminPoojaBookingListItem(
            r.Booking.Id, r.Booking.BookingNumber, poojas.Effective(r.Booking), r.Booking.UserId, r.UserName, r.Booking.PoojaNameEnSnapshot,
            r.Booking.PlaceNameEnSnapshot, r.Booking.PreferredDate, r.Booking.PoojaDate, r.Booking.MuhuratText,
            PoojaService.ReadParticipants(r.Booking.ParticipantsJson).Count, r.Booking.PriceSnapshotPaise, r.Booking.PaidPaise, r.Booking.CreatedAt)).ToList();
        return new PagedResult<AdminPoojaBookingListItem>(items, query.Page, query.PageSize, total);
    }

    public async Task<AdminPoojaBookingDto> GetBookingAsync(Guid? astrologerId, Guid id, CancellationToken cancellationToken)
    {
        var booking = await LoadAsync(astrologerId, id, track: false, cancellationToken);
        var user = await db.Users.IgnoreQueryFilters().AsNoTracking().Where(u => u.Id == booking.UserId)
            .Select(u => new { u.Name, u.PhoneNumber }).FirstOrDefaultAsync(cancellationToken);
        var dto = await poojas.ToDtoAsync(booking, cancellationToken);
        var status = dto.Status;
        var today = scheduler.Today;
        var canComplete = status is PoojaBookingStatus.Scheduled && booking.PoojaDate <= today;
        return new AdminPoojaBookingDto(
            dto, booking.UserId, user?.Name, user?.PhoneNumber, booking.AdminNotes, booking.CompletionOverrideReason, Earliest(booking),
            status is PoojaBookingStatus.AdvancePaid or PoojaBookingStatus.FullyPaid or PoojaBookingStatus.Scheduled,
            canComplete, canComplete && !booking.IsFullyPaid,
            status is PoojaBookingStatus.PendingPayment or PoojaBookingStatus.AdvancePaid or PoojaBookingStatus.FullyPaid or PoojaBookingStatus.Scheduled);
    }

    /// <summary>Sets (or moves) the pooja date from the muhurat. The user is told the date; a moved date is announced again.</summary>
    public async Task<AdminPoojaBookingDto> ScheduleAsync(Guid adminId, Guid? astrologerId, Guid id, SchedulePoojaRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var booking = await LoadAsync(astrologerId, id, track: true, cancellationToken);
        if (booking.Status is not (PoojaBookingStatus.AdvancePaid or PoojaBookingStatus.FullyPaid or PoojaBookingStatus.Scheduled))
        {
            throw new ConflictException("pooja.not_schedulable", "Only paid bookings that are not completed or cancelled can be given a date.");
        }

        var earliest = Earliest(booking);
        if (request.PoojaDate < earliest || request.PoojaDate > scheduler.Today.AddYears(1))
        {
            throw new AppException(400, "pooja.date_too_early",
                $"The pooja date must be at least {options.Value.MinDaysAhead} days after booking and not in the past: from {earliest:yyyy-MM-dd}.");
        }

        var from = booking.PoojaDate;
        var muhurat = string.IsNullOrWhiteSpace(request.MuhuratText) ? null : request.MuhuratText.Trim();
        var changed = from != request.PoojaDate || booking.MuhuratText != muhurat;
        booking.PoojaDate = request.PoojaDate;
        booking.MuhuratText = muhurat;
        booking.Status = PoojaBookingStatus.Scheduled;
        booking.ScheduledAt = timeProvider.GetUtcNow();
        audit.Record(ActorType.Admin, adminId, "pooja_booking.schedule", nameof(PoojaBooking), booking.Id.ToString(),
            new { booking.BookingNumber, from, to = request.PoojaDate, muhurat });
        await SaveOrConflictAsync(cancellationToken);
        if (changed)
        {
            await events.PoojaScheduledAsync(id, cancellationToken);
        }

        return await GetBookingAsync(astrologerId, id, cancellationToken);
    }

    /// <summary>
    /// Marks the pooja completed once its date has come. With a balance still due it needs a reason, which is stored and
    /// audited. The user is told the certificate is ready.
    /// </summary>
    public async Task<AdminPoojaBookingDto> CompleteAsync(Guid adminId, Guid? astrologerId, Guid id, CompletePoojaRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var booking = await LoadAsync(astrologerId, id, track: true, cancellationToken);
        if (booking.Status != PoojaBookingStatus.Scheduled || booking.PoojaDate is null)
        {
            throw new ConflictException("pooja.not_completable", "Give the pooja a date first; only scheduled poojas can be completed.");
        }

        if (booking.PoojaDate > scheduler.Today)
        {
            throw new ConflictException("pooja.not_yet", "A pooja can be marked completed on or after its date.");
        }

        var overrideReason = string.IsNullOrWhiteSpace(request.OverrideReason) ? null : request.OverrideReason.Trim();
        if (!booking.IsFullyPaid && overrideReason is null)
        {
            throw new ConflictException("pooja.balance_due", "The balance is not paid.",
                $"{NotificationTemplates.Rupees(booking.BalancePaise)} is still due. Give a reason to complete it anyway.");
        }

        booking.Status = PoojaBookingStatus.Completed;
        booking.CompletedAt = timeProvider.GetUtcNow();
        booking.CompletionOverrideReason = booking.IsFullyPaid ? null : overrideReason;
        audit.Record(ActorType.Admin, adminId, booking.IsFullyPaid ? "pooja_booking.complete" : "pooja_booking.complete_override", nameof(PoojaBooking),
            booking.Id.ToString(), new { booking.BookingNumber, balancePaise = booking.BalancePaise, reason = booking.CompletionOverrideReason });
        await SaveOrConflictAsync(cancellationToken);
        await events.PoojaCompletedAsync(id, cancellationToken);
        return await GetBookingAsync(astrologerId, id, cancellationToken);
    }

    /// <summary>Cancels a booking that is not completed. Refunds everything paid unless the fee is to be kept.</summary>
    public async Task<AdminPoojaBookingDto> CancelAsync(Guid adminId, Guid? astrologerId, Guid id, AdminCancelPoojaRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        await LoadAsync(astrologerId, id, track: false, cancellationToken);
        var reason = request.Reason.Trim();
        var outcome = await poojas.CancelBookingAsync(id, reason, byUser: false, request.DeductFee, ActorType.Admin, adminId, cancellationToken);
        await poojas.RefundAsync(id, outcome, $"Pooja cancelled by the astrologer's team: {reason}", ActorType.Admin, adminId, cancellationToken);
        await events.PoojaCancelledAsync(id, byAdmin: true, cancellationToken);
        return await GetBookingAsync(astrologerId, id, cancellationToken);
    }

    public async Task<AdminPoojaBookingDto> UpdateNotesAsync(Guid adminId, Guid? astrologerId, Guid id, UpdatePoojaNotesRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var booking = await LoadAsync(astrologerId, id, track: true, cancellationToken);
        booking.AdminNotes = string.IsNullOrWhiteSpace(request.AdminNotes) ? null : request.AdminNotes.Trim();
        audit.Record(ActorType.Admin, adminId, "pooja_booking.notes", nameof(PoojaBooking), booking.Id.ToString(), new { booking.BookingNumber });
        await SaveOrConflictAsync(cancellationToken);
        return await GetBookingAsync(astrologerId, id, cancellationToken);
    }

    public async Task<string> GetCertificateHtmlAsync(Guid? astrologerId, Guid id, CancellationToken cancellationToken)
    {
        var booking = await LoadAsync(astrologerId, id, track: false, cancellationToken);
        return await poojas.RenderCertificateAsync(booking, cancellationToken);
    }

    // ---------- Helpers ----------

    private DateOnly Earliest(PoojaBooking booking) =>
        PoojaRules.EarliestDate(DateOnly.FromDateTime(scheduler.InZone(booking.CreatedAt).DateTime), scheduler.Today, options.Value.MinDaysAhead);

    private async Task<PoojaBooking> LoadAsync(Guid? astrologerId, Guid id, bool track, CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var query = track ? db.PoojaBookings : db.PoojaBookings.AsNoTracking();
        return await query.FirstOrDefaultAsync(b => b.Id == id && b.AstrologerId == astrologer, cancellationToken)
            ?? throw new NotFoundException("Booking");
    }

    private async Task<Dictionary<Guid, int>> OpenCountsAsync(List<Guid> poojaIds, CancellationToken cancellationToken) =>
        await db.PoojaBookings.AsNoTracking()
            .Where(b => poojaIds.Contains(b.PoojaId)
                && (b.Status == PoojaBookingStatus.AdvancePaid || b.Status == PoojaBookingStatus.FullyPaid || b.Status == PoojaBookingStatus.Scheduled))
            .GroupBy(b => b.PoojaId)
            .Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Key, x => x.Count, cancellationToken);

    private void Apply(Pooja pooja, SavePoojaRequest request)
    {
        pooja.NameEn = request.NameEn.Trim();
        pooja.NameHi = request.NameHi.Trim();
        pooja.DescriptionEn = Clean(request.DescriptionEn);
        pooja.DescriptionHi = Clean(request.DescriptionHi);
        pooja.BenefitsEn = Clean(request.BenefitsEn);
        pooja.BenefitsHi = Clean(request.BenefitsHi);
        pooja.ImageUrl = Clean(request.ImageUrl);
        pooja.DurationEn = Clean(request.DurationEn);
        pooja.DurationHi = Clean(request.DurationHi);
        pooja.PricePaise = request.PricePaise;
        pooja.AdvanceEnabled = request.AdvanceEnabled;
        pooja.AdvancePercent = request.AdvancePercent;
        pooja.CancellationFeePercent = request.CancellationFeePercent;
        pooja.MaxParticipants = request.MaxParticipants;
        pooja.SortOrder = request.SortOrder;
        pooja.IsActive = request.IsActive;

        // Places left out are hidden, never deleted: bookings point at them.
        var listed = request.Places.Where(p => p.Id is not null).Select(p => p.Id!.Value).ToHashSet();
        foreach (var gone in pooja.Places.Where(p => !listed.Contains(p.Id)))
        {
            gone.IsActive = false;
        }

        for (var i = 0; i < request.Places.Count; i++)
        {
            var item = request.Places[i];
            var place = item.Id is { } placeId ? pooja.Places.First(p => p.Id == placeId) : null;
            if (place is null)
            {
                place = new PoojaPlace { PoojaId = pooja.Id, NameEn = string.Empty, NameHi = string.Empty };
                pooja.Places.Add(place);
                db.PoojaPlaces.Add(place);
            }

            place.NameEn = item.NameEn.Trim();
            place.NameHi = item.NameHi.Trim();
            place.PricePaise = item.PricePaise;
            place.IsActive = item.IsActive;
            place.SortOrder = i;
        }
    }

    private static AdminPoojaDto ToDto(Pooja p, int open) => new(
        p.Id, p.NameEn, p.NameHi, p.DescriptionEn, p.DescriptionHi, p.BenefitsEn, p.BenefitsHi, p.ImageUrl, p.DurationEn, p.DurationHi, p.PricePaise,
        p.AdvanceEnabled, p.AdvancePercent, p.CancellationFeePercent, p.MaxParticipants, p.SortOrder, p.IsActive,
        p.Places.OrderBy(x => x.SortOrder).Select(x => new AdminPoojaPlaceDto(x.Id, x.NameEn, x.NameHi, x.PricePaise, x.SortOrder, x.IsActive)).ToList(), open);

    private async Task SaveOrConflictAsync(CancellationToken cancellationToken)
    {
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ClearChangeTracker();
            throw new ConflictException("pooja.changed", "This booking changed meanwhile (for example a payment arrived). Reload and try again.");
        }
    }

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
