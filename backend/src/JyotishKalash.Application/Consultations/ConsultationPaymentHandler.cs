using JyotishKalash.Application.Common;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Application.Payments;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Domain.Payments;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Consultations;

/// <summary>
/// Pays for a consultation hold. The price is the one copied onto the booking when it was made. On capture the booking
/// becomes Confirmed; if the hold lapsed meanwhile, <see cref="BookingSettings.LatePaymentPolicy"/> decides between
/// confirming (when the slot is still free) and refunding.
/// </summary>
public sealed class ConsultationPaymentHandler(IAppDbContext db, ConsultationScheduler scheduler, IScheduleLock scheduleLock, IAuditLogger audit, INotificationEvents events)
    : IPaymentPurposeHandler
{
    public PaymentPurposeType PurposeType => PaymentPurposeType.Consultation;

    public async Task<PaymentQuote> QuoteAsync(Guid userId, Guid purposeId, CancellationToken cancellationToken)
    {
        var booking = await db.ConsultationBookings.AsNoTracking().FirstOrDefaultAsync(b => b.Id == purposeId && b.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Booking");
        if (booking.Status != BookingStatus.PendingPayment || booking.HoldExpiresAt <= scheduler.Now)
        {
            throw new ConflictException("payment.not_payable", "This booking can no longer be paid for. Please book again.");
        }

        var type = await db.ConsultationTypes.IgnoreQueryFilters().AsNoTracking().FirstAsync(t => t.Id == booking.ConsultationTypeId, cancellationToken);
        return new PaymentQuote(booking.PricePaise, $"{type.NameEn} · {booking.BookingNumber}");
    }

    public async Task<CaptureOutcome> OnCapturedAsync(Payment payment, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(payment);

        var paymentId = payment.Id;
        var bookingId = payment.PurposeId;
        var astrologerId = await db.ConsultationBookings.AsNoTracking()
            .Where(b => b.Id == bookingId).Select(b => (Guid?)b.AstrologerId).FirstOrDefaultAsync(cancellationToken);
        if (astrologerId is null)
        {
            return CaptureOutcome.Refund("The booking no longer exists.");
        }

        var confirmedNow = false;
        var outcome = await scheduleLock.RunExclusiveAsync(astrologerId.Value, async ct =>
        {
            confirmedNow = false; // the lock may run this again after a transient failure
            var booking = await db.ConsultationBookings.FirstAsync(b => b.Id == bookingId, ct);
            if (booking.Status is BookingStatus.Confirmed or BookingStatus.Completed or BookingStatus.NoShow)
            {
                return CaptureOutcome.Done; // already fulfilled (handler retried)
            }

            var now = scheduler.Now;
            var holdLive = booking.Status == BookingStatus.PendingPayment && booking.HoldExpiresAt > now;
            if (!holdLive)
            {
                var lapsed = booking.Status == BookingStatus.Expired || booking.Status == BookingStatus.PendingPayment;
                if (!lapsed)
                {
                    return CaptureOutcome.Refund("The booking was cancelled before the payment arrived.");
                }

                var settings = await scheduler.GetSettingsAsync(booking.AstrologerId, track: false, ct);
                if (settings.LatePaymentPolicy == LatePaymentPolicy.Refund)
                {
                    return CaptureOutcome.Refund("The payment arrived after the booking hold expired.");
                }

                var duration = (int)(booking.EndAt - booking.StartAt).TotalMinutes;
                var date = SlotEngine.LocalDate(booking.StartAt, scheduler.Zone);
                var request = await scheduler.BuildSlotRequestAsync(booking.AstrologerId, duration, date, date, settings, booking.Id, ct);
                if (!SlotEngine.IsAvailable(request, booking.StartAt))
                {
                    return CaptureOutcome.Refund("The payment arrived after the hold expired and the slot is no longer free.");
                }
            }

            booking.Status = BookingStatus.Confirmed;
            booking.ConfirmedAt = now;
            booking.HoldExpiresAt = null;
            booking.CancelledAt = null;
            booking.CancelledBy = null;
            booking.CancelReason = null;
            audit.Record(ActorType.System, null, "consultation.confirm", nameof(ConsultationBooking), booking.Id.ToString(),
                new { paymentId, late = !holdLive });
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException)
            {
                // The unique (astrologer, start) index: another booking holds this time.
                db.ClearChangeTracker();
                return CaptureOutcome.Refund("The payment arrived after the hold expired and the slot is no longer free.");
            }

            confirmedNow = true;
            return CaptureOutcome.Done;
        }, cancellationToken);

        // Outside the lock: telling the user must not hold up other bookings.
        if (confirmedNow)
        {
            await events.BookingConfirmedAsync(bookingId, cancellationToken);
        }

        return outcome;
    }
}
