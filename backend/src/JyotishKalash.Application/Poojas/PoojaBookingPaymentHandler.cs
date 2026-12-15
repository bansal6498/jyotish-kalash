using JyotishKalash.Application.Common;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Application.Payments;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Poojas;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Poojas;

/// <summary>
/// Pays for a pooja booking through the 1.7 payment service, in one or two parts: the advance (or the full price), then
/// the balance. Each captured payment is applied once: a <see cref="PoojaBookingPayment"/> row with a unique payment id
/// is saved together with the new paid total, so a retried capture changes nothing. A payment for a booking that was
/// cancelled, completed or already paid (e.g. paid twice from two phones) is refunded.
/// </summary>
public sealed class PoojaBookingPaymentHandler(IAppDbContext db, IAuditLogger audit, INotificationEvents events, TimeProvider timeProvider)
    : IPaymentPurposeHandler
{
    private const int MaxAttempts = 5;

    public PaymentPurposeType PurposeType => PaymentPurposeType.Pooja;

    public bool AllowsSeveralPayments => true;

    public async Task<PaymentQuote> QuoteAsync(Guid userId, Guid purposeId, CancellationToken cancellationToken)
    {
        var booking = await db.PoojaBookings.AsNoTracking().FirstOrDefaultAsync(b => b.Id == purposeId && b.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Booking");
        var now = timeProvider.GetUtcNow();
        var status = booking.Status == PoojaBookingStatus.PendingPayment && booking.ExpiresAt <= now ? PoojaBookingStatus.Expired : booking.Status;
        var amount = PoojaService.NextPayment(booking, status);
        if (amount <= 0)
        {
            throw new ConflictException("payment.not_payable", status == PoojaBookingStatus.Expired
                ? "This booking was not paid in time. Please book again."
                : "Nothing is due on this booking.");
        }

        var part = status == PoojaBookingStatus.PendingPayment
            ? booking.PayAdvance ? "advance" : "full payment"
            : "balance";
        return new PaymentQuote(amount, $"Pooja {booking.BookingNumber} ({part})");
    }

    public async Task<CaptureOutcome> OnCapturedAsync(Payment payment, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(payment);

        var paymentId = payment.Id;
        var amount = payment.AmountPaise;
        var bookingId = payment.PurposeId;
        for (var attempt = 1; ; attempt++)
        {
            db.ClearChangeTracker();
            var booking = await db.PoojaBookings.FirstOrDefaultAsync(b => b.Id == bookingId, cancellationToken);
            if (booking is null)
            {
                return CaptureOutcome.Refund("The booking no longer exists.");
            }

            if (await db.PoojaBookingPayments.AnyAsync(l => l.PaymentId == paymentId, cancellationToken))
            {
                // Applied on an earlier try.
                return CaptureOutcome.Done;
            }

            if (booking.Status is PoojaBookingStatus.Cancelled or PoojaBookingStatus.Refunded)
            {
                return CaptureOutcome.Refund("The booking was cancelled before the payment arrived.");
            }

            if (booking.Status == PoojaBookingStatus.Completed)
            {
                return CaptureOutcome.Refund("The pooja was already completed.");
            }

            if (amount > booking.BalancePaise)
            {
                return CaptureOutcome.Refund(booking.BalancePaise == 0 ? "The booking was already paid." : "More than the balance due was paid.");
            }

            var now = timeProvider.GetUtcNow();
            var first = booking.PaidPaise == 0;
            var late = booking.Status == PoojaBookingStatus.Expired;
            booking.PaidPaise += amount;
            booking.Status = PoojaRules.StatusAfterPayment(booking.Status, booking.PaidPaise, booking.PriceSnapshotPaise, booking.PoojaDate);
            booking.PaidAt ??= now;
            if (booking.IsFullyPaid)
            {
                booking.FullyPaidAt ??= now;
            }

            if (late)
            {
                booking.CancelledAt = null;
                booking.CancelReason = null;
            }

            db.PoojaBookingPayments.Add(new PoojaBookingPayment { BookingId = booking.Id, PaymentId = paymentId, AmountPaise = amount });
            audit.Record(ActorType.System, null, "pooja_booking.paid", nameof(PoojaBooking), booking.Id.ToString(),
                new { paymentId, booking.BookingNumber, amountPaise = amount, booking.PaidPaise, booking.Status, late });
            if (await TrySaveAsync(attempt, cancellationToken))
            {
                await events.PoojaPaidAsync(bookingId, paymentId, first, cancellationToken);
                return CaptureOutcome.Done;
            }
        }
    }

    /// <summary>Saves; on a concurrency conflict (or the same payment applied by another settler) returns false so the caller reads again.</summary>
    private async Task<bool> TrySaveAsync(int attempt, CancellationToken cancellationToken)
    {
        try
        {
            await db.SaveChangesAsync(cancellationToken);
            return true;
        }
        catch (DbUpdateException) when (attempt < MaxAttempts)
        {
            // DbUpdateConcurrencyException (the booking changed) or a unique-index hit on the payment link: read again.
            return false;
        }
    }
}
