using System.Security.Cryptography;
using System.Text.Json;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Application.Payments;
using JyotishKalash.Application.Users;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Poojas;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Application.Poojas;

/// <summary>
/// The user's side of poojas: catalogue, booking (with the first payment), the balance, cancel with the pooja's fee,
/// rebook and the certificate; plus the expiry sweep for bookings never paid. Payments are applied by
/// <see cref="PoojaBookingPaymentHandler"/>.
/// </summary>
public sealed class PoojaService(
    IAppDbContext db,
    ConsultationScheduler scheduler,
    PaymentService payments,
    RefundService refunds,
    IAuditLogger audit,
    INotificationEvents events,
    IOptions<PoojaOptions> options,
    TimeProvider timeProvider)
{
    private const string NumberAlphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

    internal static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private DateTimeOffset Now => timeProvider.GetUtcNow();

    // ---------- Catalogue ----------

    public async Task<IReadOnlyList<PoojaListItemDto>> ListAsync(CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.GetPublicAstrologerAsync(cancellationToken);
        if (astrologer is null)
        {
            return [];
        }

        var poojas = await db.Poojas.AsNoTracking()
            .Where(p => p.AstrologerId == astrologer.Id && p.IsActive && p.Places.Any(pl => pl.IsActive))
            .Include(p => p.Places)
            .OrderBy(p => p.SortOrder).ThenBy(p => p.NameEn)
            .ToListAsync(cancellationToken);
        return poojas.Select(p =>
        {
            var places = ActivePlaces(p);
            return new PoojaListItemDto(p.Id, p.NameEn, p.NameHi, p.ImageUrl, places.Min(pl => pl.PricePaise), p.DurationEn, p.DurationHi, places.Count);
        }).ToList();
    }

    public async Task<PoojaDto> GetAsync(Guid id, CancellationToken cancellationToken)
    {
        var pooja = await LoadPublicPoojaAsync(id, cancellationToken);
        return new PoojaDto(
            pooja.Id, pooja.NameEn, pooja.NameHi, pooja.DescriptionEn, pooja.DescriptionHi, pooja.BenefitsEn, pooja.BenefitsHi, pooja.ImageUrl,
            pooja.DurationEn, pooja.DurationHi, ActivePlaces(pooja), pooja.AdvanceEnabled, pooja.AdvancePercent, pooja.CancellationFeePercent,
            pooja.MaxParticipants, options.Value.MinDaysAhead);
    }

    // ---------- Bookings ----------

    /// <summary>
    /// Books a pooja. The price comes from the place (or the pooja); the first payment is the advance when the user asks for
    /// it and the pooja allows it, otherwise the full price. Pay it next with <c>POST /payments</c>.
    /// </summary>
    public async Task<PoojaBookingDto> CreateAsync(Guid userId, CreatePoojaBookingRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var pooja = await LoadPublicPoojaAsync(request.PoojaId, cancellationToken);
        var booking = NewBooking(userId, pooja, request.PlaceId, request.Participants, request.SankalpText, request.PreferredDate, request.PayAdvance, null);
        db.PoojaBookings.Add(booking);
        audit.Record(ActorType.User, userId, "pooja_booking.create", nameof(PoojaBooking), booking.Id.ToString(),
            new { booking.BookingNumber, booking.PoojaId, booking.PlaceId, booking.PriceSnapshotPaise, booking.PayAdvance, participants = request.Participants.Count });
        await db.SaveChangesAsync(cancellationToken);
        return await GetMineAsync(userId, booking.Id, cancellationToken);
    }

    /// <summary>A new booking with the same pooja, participants and sankalp, at today's price and settings.</summary>
    public async Task<PoojaBookingDto> RebookAsync(Guid userId, Guid bookingId, RebookPoojaRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var source = await db.PoojaBookings.AsNoTracking().FirstOrDefaultAsync(b => b.Id == bookingId && b.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Booking");
        var pooja = await db.Poojas.AsNoTracking().Include(p => p.Places).FirstOrDefaultAsync(p => p.Id == source.PoojaId && p.IsActive, cancellationToken)
            ?? throw new ConflictException("pooja.unavailable", "This pooja is not offered any more.");
        var participants = ReadParticipants(source.ParticipantsJson);
        if (participants.Count == 0)
        {
            throw new ConflictException("pooja.rebook_unavailable", "The details of this booking are no longer kept. Please book again.");
        }

        var booking = NewBooking(userId, pooja, request.PlaceId ?? source.PlaceId, participants, source.SankalpText, request.PreferredDate, request.PayAdvance, source.Id);
        db.PoojaBookings.Add(booking);
        audit.Record(ActorType.User, userId, "pooja_booking.rebook", nameof(PoojaBooking), booking.Id.ToString(),
            new { booking.BookingNumber, from = source.BookingNumber, booking.PlaceId, booking.PriceSnapshotPaise });
        await db.SaveChangesAsync(cancellationToken);
        return await GetMineAsync(userId, booking.Id, cancellationToken);
    }

    /// <summary>Starts the payment of what is due now (the first payment, or the balance).</summary>
    public async Task<CheckoutDto> PayAsync(Guid userId, Guid bookingId, CancellationToken cancellationToken)
    {
        if (!await db.PoojaBookings.AsNoTracking().AnyAsync(b => b.Id == bookingId && b.UserId == userId, cancellationToken))
        {
            throw new NotFoundException("Booking");
        }

        return await payments.CreateAsync(userId, new CreatePaymentRequest(PaymentPurposeType.Pooja, bookingId), cancellationToken);
    }

    public async Task<PagedResult<PoojaBookingListItemDto>> ListMineAsync(Guid userId, PageRequest page, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(page);

        var now = Now;

        // Bookings never paid that lapsed are noise for the user; they are left out.
        var bookings = db.PoojaBookings.AsNoTracking()
            .Where(b => b.UserId == userId && b.Status != PoojaBookingStatus.Expired
                && !(b.Status == PoojaBookingStatus.PendingPayment && b.ExpiresAt <= now));
        var total = await bookings.CountAsync(cancellationToken);
        var rows = await bookings.OrderByDescending(b => b.CreatedAt)
            .Skip((page.Page - 1) * page.PageSize).Take(page.PageSize)
            .Select(b => new
            {
                b.Id, b.BookingNumber, b.Status, b.PoojaNameEnSnapshot, b.PoojaNameHiSnapshot, b.PlaceNameEnSnapshot, b.PlaceNameHiSnapshot,
                b.PoojaDate, b.PriceSnapshotPaise, b.PaidPaise, b.CreatedAt,
                Image = db.Poojas.Where(p => p.Id == b.PoojaId).Select(p => p.ImageUrl).FirstOrDefault(),
            })
            .ToListAsync(cancellationToken);
        var items = rows.Select(r => new PoojaBookingListItemDto(
            r.Id, r.BookingNumber, r.Status, r.PoojaNameEnSnapshot, r.PoojaNameHiSnapshot, r.PlaceNameEnSnapshot, r.PlaceNameHiSnapshot, r.Image, r.PoojaDate,
            r.PriceSnapshotPaise, Math.Max(0, r.PriceSnapshotPaise - r.PaidPaise), r.CreatedAt)).ToList();
        return new PagedResult<PoojaBookingListItemDto>(items, page.Page, page.PageSize, total);
    }

    public async Task<PoojaBookingDto> GetMineAsync(Guid userId, Guid bookingId, CancellationToken cancellationToken)
    {
        var booking = await db.PoojaBookings.AsNoTracking().FirstOrDefaultAsync(b => b.Id == bookingId && b.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Booking");
        return await ToDtoAsync(booking, cancellationToken);
    }

    /// <summary>
    /// Cancels in the app: until the end of the day before the pooja (IST), or any time while no date is set. The pooja's
    /// cancellation fee is kept from what was paid and the rest refunded. Later, the user must contact support.
    /// </summary>
    public async Task<PoojaBookingDto> CancelAsync(Guid userId, Guid bookingId, CancelPoojaBookingRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (!await db.PoojaBookings.AsNoTracking().AnyAsync(b => b.Id == bookingId && b.UserId == userId, cancellationToken))
        {
            throw new NotFoundException("Booking");
        }

        var reason = string.IsNullOrWhiteSpace(request.Reason) ? "Cancelled by the user." : request.Reason.Trim();
        var outcome = await CancelBookingAsync(bookingId, reason, byUser: true, deductFee: true, ActorType.User, userId, cancellationToken);
        await RefundAsync(bookingId, outcome, "Pooja cancelled by the user.", ActorType.User, userId, cancellationToken);
        await events.PoojaCancelledAsync(bookingId, byAdmin: false, cancellationToken);
        return await GetMineAsync(userId, bookingId, cancellationToken);
    }

    /// <summary>The certificate as a printable HTML page (English and Hindi), once the pooja is completed.</summary>
    public async Task<string> GetCertificateHtmlAsync(Guid userId, Guid bookingId, CancellationToken cancellationToken)
    {
        var booking = await db.PoojaBookings.AsNoTracking().FirstOrDefaultAsync(b => b.Id == bookingId && b.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Booking");
        return await RenderCertificateAsync(booking, cancellationToken);
    }

    /// <summary>
    /// Marks unpaid bookings whose time ran out as Expired. Bookings with a payment that Razorpay is still holding, or that
    /// was captured and not yet applied, are left for the payment to settle.
    /// </summary>
    public async Task<int> ExpireAsync(CancellationToken cancellationToken)
    {
        var now = Now;
        var due = await db.PoojaBookings
            .Where(b => b.Status == PoojaBookingStatus.PendingPayment && b.ExpiresAt <= now
                && !db.Payments.Any(p => p.PurposeType == PaymentPurposeType.Pooja && p.PurposeId == b.Id
                    && (p.Status == PaymentStatus.Authorized || (p.Status == PaymentStatus.Captured && p.FulfilledAt == null))))
            .OrderBy(b => b.ExpiresAt)
            .Take(200)
            .ToListAsync(cancellationToken);
        if (due.Count == 0)
        {
            return 0;
        }

        foreach (var booking in due)
        {
            booking.Status = PoojaBookingStatus.Expired;
            booking.CancelledAt = now;
            booking.CancelReason = "Not paid in time.";
        }

        try
        {
            await db.SaveChangesAsync(cancellationToken);
            return due.Count;
        }
        catch (DbUpdateConcurrencyException)
        {
            // A payment or the user got there first; the next sweep looks again.
            db.ClearChangeTracker();
            return 0;
        }
    }

    // ---------- Shared with admin ----------

    /// <summary>Result of <see cref="CancelBookingAsync"/>: what was paid, the fee kept and what is to be refunded.</summary>
    internal sealed record CancelOutcome(long PaidPaise, long FeePaise, long RefundPaise);

    /// <summary>
    /// Cancels in one save, re-checking the status on every try. Sets Refunded when money goes back, otherwise Cancelled.
    /// The caller asks for the refund afterwards (outside the booking's row lock).
    /// </summary>
    internal async Task<CancelOutcome> CancelBookingAsync(
        Guid bookingId, string reason, bool byUser, bool deductFee, ActorType actor, Guid? actorId, CancellationToken cancellationToken)
    {
        for (var attempt = 1; ; attempt++)
        {
            db.ClearChangeTracker();
            var booking = await db.PoojaBookings.FirstAsync(b => b.Id == bookingId, cancellationToken);
            var status = Effective(booking);
            if (byUser && !PoojaRules.UserCanCancel(status, booking.PoojaDate, scheduler.Today))
            {
                throw status is PoojaBookingStatus.AdvancePaid or PoojaBookingStatus.FullyPaid or PoojaBookingStatus.Scheduled
                    ? new ConflictException("pooja.cancel_window_closed", "This pooja can no longer be cancelled in the app.",
                        "Cancellation closes at the end of the day before the pooja. Please contact support.")
                    : new ConflictException("pooja.not_cancellable", "This booking can no longer be cancelled.");
            }

            if (!byUser && status is not (PoojaBookingStatus.PendingPayment or PoojaBookingStatus.AdvancePaid or PoojaBookingStatus.FullyPaid or PoojaBookingStatus.Scheduled))
            {
                throw new ConflictException("pooja.not_cancellable", "Completed, cancelled or expired bookings cannot be cancelled.");
            }

            var paid = booking.PaidPaise;
            var fee = deductFee ? PoojaRules.CancellationFee(paid, booking.CancellationFeePercentSnapshot) : 0;
            var refund = paid - fee;
            booking.Status = refund > 0 ? PoojaBookingStatus.Refunded : PoojaBookingStatus.Cancelled;
            booking.CancellationFeePaise = fee;
            booking.CancelledAt = Now;
            booking.CancelReason = reason;
            audit.Record(actor, actorId, "pooja_booking.cancel", nameof(PoojaBooking), booking.Id.ToString(),
                new { booking.BookingNumber, reason, byUser, paidPaise = paid, feePaise = fee, refundPaise = refund });
            try
            {
                await db.SaveChangesAsync(cancellationToken);
                return new CancelOutcome(paid, fee, refund);
            }
            catch (DbUpdateConcurrencyException) when (attempt < 5)
            {
                // A payment or the admin moved first: read again and decide again.
            }
        }
    }

    internal async Task RefundAsync(Guid bookingId, CancelOutcome outcome, string reason, ActorType actor, Guid? actorId, CancellationToken cancellationToken)
    {
        if (outcome.RefundPaise > 0)
        {
            var text = outcome.FeePaise > 0 ? $"{reason} Cancellation fee of {NotificationTemplates.Rupees(outcome.FeePaise)} kept." : reason;
            await refunds.RefundPurposeAmountAsync(PaymentPurposeType.Pooja, bookingId, outcome.RefundPaise, text, actor, actorId, cancellationToken);
        }
    }

    internal async Task<string> RenderCertificateAsync(PoojaBooking booking, CancellationToken cancellationToken)
    {
        if (booking.Status != PoojaBookingStatus.Completed || booking.PoojaDate is null)
        {
            throw new ConflictException("pooja.certificate_unavailable", "The certificate is available once the pooja is completed.");
        }

        var astrologer = await db.Astrologers.AsNoTracking().FirstAsync(a => a.Id == booking.AstrologerId, cancellationToken);
        return PoojaCertificate.Render(booking, ReadParticipants(booking.ParticipantsJson), astrologer.DisplayNameEn, astrologer.DisplayNameHi);
    }

    internal async Task<PoojaBookingDto> ToDtoAsync(PoojaBooking booking, CancellationToken cancellationToken)
    {
        var status = Effective(booking);
        var image = await db.Poojas.AsNoTracking().Where(p => p.Id == booking.PoojaId).Select(p => p.ImageUrl).FirstOrDefaultAsync(cancellationToken);
        var rebookable = await db.Poojas.AsNoTracking().AnyAsync(p => p.Id == booking.PoojaId && p.IsActive && p.Places.Any(pl => pl.IsActive), cancellationToken);
        var paymentRows = await (
                from link in db.PoojaBookingPayments.AsNoTracking()
                join p in db.Payments.AsNoTracking() on link.PaymentId equals p.Id
                where link.BookingId == booking.Id
                orderby p.CapturedAt
                select new PoojaBookingPaymentDto(p.Id, link.AmountPaise, p.RefundedPaise, p.Status, p.InvoiceNumber, p.CapturedAt))
            .ToListAsync(cancellationToken);
        var next = NextPayment(booking, status);
        var canCancel = PoojaRules.UserCanCancel(status, booking.PoojaDate, scheduler.Today);
        var fee = status is PoojaBookingStatus.Cancelled or PoojaBookingStatus.Refunded
            ? booking.CancellationFeePaise
            : PoojaRules.CancellationFee(booking.PaidPaise, booking.CancellationFeePercentSnapshot);
        return new PoojaBookingDto(
            booking.Id, booking.BookingNumber, status, booking.PoojaId, booking.PlaceId, booking.PoojaNameEnSnapshot, booking.PoojaNameHiSnapshot,
            booking.PlaceNameEnSnapshot, booking.PlaceNameHiSnapshot, image, ReadParticipants(booking.ParticipantsJson), booking.SankalpText,
            booking.PreferredDate, booking.PoojaDate, booking.MuhuratText, booking.PriceSnapshotPaise, booking.PayAdvance, booking.AdvancePaise,
            booking.PaidPaise, booking.BalancePaise, next, next > 0, canCancel, booking.CancellationFeePercentSnapshot, fee, booking.CancelReason,
            status == PoojaBookingStatus.Completed, rebookable && status != PoojaBookingStatus.PendingPayment,
            status == PoojaBookingStatus.PendingPayment ? booking.ExpiresAt : null, paymentRows, booking.CreatedAt, booking.CompletedAt);
    }

    /// <summary>What can be paid now: the first payment while unpaid, then the balance until completed.</summary>
    internal static long NextPayment(PoojaBooking booking, PoojaBookingStatus status) => status switch
    {
        PoojaBookingStatus.PendingPayment => PoojaRules.FirstPayment(booking.PriceSnapshotPaise, booking.PayAdvance, booking.AdvancePaise),
        PoojaBookingStatus.AdvancePaid or PoojaBookingStatus.Scheduled => booking.BalancePaise,
        _ => 0,
    };

    /// <summary>An unpaid booking past its time shows as Expired even before the sweep stores it.</summary>
    internal PoojaBookingStatus Effective(PoojaBooking booking) =>
        booking.Status == PoojaBookingStatus.PendingPayment && booking.ExpiresAt <= Now ? PoojaBookingStatus.Expired : booking.Status;

    internal static IReadOnlyList<PoojaParticipant> ReadParticipants(string json) =>
        string.IsNullOrEmpty(json) || json == "[]" ? [] : JsonSerializer.Deserialize<List<PoojaParticipant>>(json, JsonOptions) ?? [];

    // ---------- Helpers ----------

    private PoojaBooking NewBooking(
        Guid userId, Pooja pooja, Guid placeId, IReadOnlyList<PoojaParticipant> participants, string? sankalp, DateOnly? preferredDate, bool payAdvance, Guid? rebookedFrom)
    {
        var place = pooja.Places.FirstOrDefault(p => p.Id == placeId && p.IsActive)
            ?? throw new AppException(400, "pooja.place_unknown", "Choose one of the places for this pooja.");
        if (participants.Count > pooja.MaxParticipants)
        {
            throw new AppException(400, "pooja.too_many_participants", $"This pooja takes at most {pooja.MaxParticipants} participants.");
        }

        if (payAdvance && !pooja.AdvanceEnabled)
        {
            throw new AppException(400, "pooja.advance_unavailable", "This pooja must be paid in full.");
        }

        var today = scheduler.Today;
        var earliest = today.AddDays(options.Value.MinDaysAhead);
        if (preferredDate is { } wanted && (wanted < earliest || wanted > today.AddYears(1)))
        {
            throw new AppException(400, "pooja.preferred_date_invalid", $"Choose a date from {earliest:yyyy-MM-dd} within a year.");
        }

        var price = place.PricePaise ?? pooja.PricePaise;
        return new PoojaBooking
        {
            AstrologerId = pooja.AstrologerId,
            BookingNumber = "P-" + RandomNumberGenerator.GetString(NumberAlphabet, 6),
            UserId = userId,
            PoojaId = pooja.Id,
            PlaceId = place.Id,
            PoojaNameEnSnapshot = pooja.NameEn,
            PoojaNameHiSnapshot = pooja.NameHi,
            PlaceNameEnSnapshot = place.NameEn,
            PlaceNameHiSnapshot = place.NameHi,
            ParticipantsJson = JsonSerializer.Serialize(participants.Select(Clean).ToList(), JsonOptions),
            SankalpText = string.IsNullOrWhiteSpace(sankalp) ? null : sankalp.Trim(),
            PreferredDate = preferredDate,
            PriceSnapshotPaise = price,
            PayAdvance = payAdvance,
            AdvancePaise = payAdvance ? PoojaRules.AdvanceAmount(price, pooja.AdvancePercent) : 0,
            CancellationFeePercentSnapshot = pooja.CancellationFeePercent,
            RebookedFromId = rebookedFrom,
            ExpiresAt = Now.AddHours(options.Value.UnpaidExpiryHours),
        };
    }

    private static PoojaParticipant Clean(PoojaParticipant p) => new(
        p.Name.Trim(), p.DateOfBirth, p.BirthTime.Trim(), p.BirthPlace.Trim(), p.FatherName.Trim(), p.GrandfatherName.Trim(), p.Gotra.Trim());

    private async Task<Pooja> LoadPublicPoojaAsync(Guid id, CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.GetPublicAstrologerAsync(cancellationToken) ?? throw new NotFoundException("Pooja");
        return await db.Poojas.AsNoTracking().Include(p => p.Places)
                .FirstOrDefaultAsync(p => p.Id == id && p.AstrologerId == astrologer.Id && p.IsActive && p.Places.Any(pl => pl.IsActive), cancellationToken)
            ?? throw new NotFoundException("Pooja");
    }

    private static List<PoojaPlaceDto> ActivePlaces(Pooja pooja) => pooja.Places
        .Where(p => p.IsActive)
        .OrderBy(p => p.SortOrder).ThenBy(p => p.NameEn)
        .Select(p => new PoojaPlaceDto(p.Id, p.NameEn, p.NameHi, p.PricePaise ?? pooja.PricePaise))
        .ToList();
}
