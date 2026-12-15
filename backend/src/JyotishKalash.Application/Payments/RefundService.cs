using JyotishKalash.Application.Common;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Payments;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace JyotishKalash.Application.Payments;

/// <summary>
/// Refunds: by the owner from admin, or automatically (cancellations, payments that came too late). Each refund is
/// recorded before Razorpay is asked, with its id as the receipt and idempotency key, so a retry never refunds twice.
/// The payment's status moves to (Partially)Refunded only once Razorpay reports the refund processed.
/// </summary>
public sealed partial class RefundService(IAppDbContext db, IRazorpayClient razorpay, IAuditLogger audit, TimeProvider timeProvider, ILogger<RefundService> logger, INotificationEvents events)
{
    public const string DashboardReason = "Refunded from the Razorpay Dashboard.";

    /// <summary>An owner's refund. Razorpay errors are returned to the caller and the refund is marked failed.</summary>
    public async Task<Refund> RefundAsync(Guid adminId, Guid paymentId, long? amountPaise, string reason, CancellationToken cancellationToken) =>
        await StartAsync(paymentId, amountPaise, reason, adminId, ActorType.Admin, adminId, manual: true, cancellationToken)
        ?? throw new InvalidOperationException("A manual refund always returns a refund or throws.");

    /// <summary>Refunds whatever is left of every paid payment for a purpose (e.g. a cancelled booking). Never throws for Razorpay errors.</summary>
    public async Task<int> RefundPurposeAsync(PaymentPurposeType purposeType, Guid purposeId, string reason, ActorType actor, Guid? actorId, CancellationToken cancellationToken)
    {
        var ids = await db.Payments.AsNoTracking()
            .Where(p => p.PurposeType == purposeType && p.PurposeId == purposeId
                && (p.Status == PaymentStatus.Captured || p.Status == PaymentStatus.PartiallyRefunded)
                && p.RefundRequestedPaise < p.AmountPaise)
            .Select(p => p.Id)
            .ToListAsync(cancellationToken);
        var count = 0;
        foreach (var id in ids)
        {
            if (await RefundRemainingAsync(id, reason, actor, actorId, cancellationToken) is not null)
            {
                count++;
            }
        }

        return count;
    }

    /// <summary>
    /// Refunds <paramref name="amountPaise"/> of a purpose paid in parts (e.g. a pooja cancelled with a fee kept), taking it
    /// from the newest paid payments first. Returns the amount asked of Razorpay (less than asked only if less is left).
    /// Never throws for Razorpay errors; failed submissions are retried by the reconcile job.
    /// </summary>
    public async Task<long> RefundPurposeAmountAsync(
        PaymentPurposeType purposeType, Guid purposeId, long amountPaise, string reason, ActorType actor, Guid? actorId, CancellationToken cancellationToken)
    {
        if (amountPaise <= 0)
        {
            return 0;
        }

        var payments = await db.Payments.AsNoTracking()
            .Where(p => p.PurposeType == purposeType && p.PurposeId == purposeId
                && (p.Status == PaymentStatus.Captured || p.Status == PaymentStatus.PartiallyRefunded)
                && p.RefundRequestedPaise < p.AmountPaise)
            .OrderByDescending(p => p.CapturedAt)
            .Select(p => new { p.Id, Left = p.AmountPaise - p.RefundRequestedPaise })
            .ToListAsync(cancellationToken);
        var left = amountPaise;
        foreach (var payment in payments)
        {
            if (left <= 0)
            {
                break;
            }

            var part = Math.Min(left, payment.Left);
            if (await StartAsync(payment.Id, part, reason, null, actor, actorId, manual: false, cancellationToken) is not null)
            {
                left -= part;
            }
        }

        return amountPaise - left;
    }

    /// <summary>Automatic full refund of what is left. Returns null when nothing is left to refund.</summary>
    public Task<Refund?> RefundRemainingAsync(Guid paymentId, string reason, ActorType actor, Guid? actorId, CancellationToken cancellationToken) =>
        StartAsync(paymentId, null, reason, null, actor, actorId, manual: false, cancellationToken);

    /// <summary>
    /// Applies a refund as Razorpay reports it (webhook or fetch). A refund made on the Razorpay Dashboard is recorded too.
    /// Returns false when the refund is not for one of our captured payments.
    /// </summary>
    public async Task<bool> ApplyRazorpayRefundAsync(RazorpayRefund remote, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(remote);

        var refund = await db.Refunds.FirstOrDefaultAsync(r => r.RazorpayRefundId == remote.Id, cancellationToken);
        if (refund is null && Guid.TryParseExact(remote.Receipt, "N", out var ourId))
        {
            refund = await db.Refunds.FirstOrDefaultAsync(r => r.Id == ourId, cancellationToken);
        }

        Payment? payment;
        if (refund is null)
        {
            payment = await db.Payments.FirstOrDefaultAsync(p => p.RazorpayPaymentId == remote.PaymentId, cancellationToken);
            if (payment is null || !payment.IsPaid)
            {
                return false;
            }

            refund = new Refund { PaymentId = payment.Id, AmountPaise = remote.Amount, Reason = DashboardReason, RazorpayRefundId = remote.Id };
            db.Refunds.Add(refund);
            payment.RefundRequestedPaise += remote.Amount;
            audit.Record(ActorType.System, null, "payment.refund", nameof(Payment), payment.Id.ToString(),
                new { refundId = refund.Id, amountPaise = remote.Amount, reason = DashboardReason, automatic = false, dashboard = true });
        }
        else
        {
            payment = await db.Payments.FirstAsync(p => p.Id == refund.PaymentId, cancellationToken);
            refund.RazorpayRefundId ??= remote.Id;
        }

        var wasProcessed = refund.Status == RefundStatus.Processed;
        Apply(payment, refund, remote.Status);
        await db.SaveChangesAsync(cancellationToken);
        if (!wasProcessed && refund.Status == RefundStatus.Processed)
        {
            await events.RefundProcessedAsync(refund.Id, cancellationToken);
        }

        return true;
    }

    /// <summary>Retries automatic refunds Razorpay did not accept yet and asks Razorpay about refunds still pending.</summary>
    public async Task<int> RetryPendingAsync(CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow();
        var unsent = await db.Refunds.AsNoTracking()
            .Where(r => r.Status == RefundStatus.Pending && r.RazorpayRefundId == null && r.UpdatedAt <= now.AddMinutes(-2) && r.CreatedAt >= now.AddDays(-7))
            .Select(r => r.Id).Take(100).ToListAsync(cancellationToken);
        var waiting = await db.Refunds.AsNoTracking()
            .Where(r => r.Status == RefundStatus.Pending && r.RazorpayRefundId != null && r.UpdatedAt <= now.AddMinutes(-10))
            .Select(r => new { r.Id, r.RazorpayRefundId }).Take(100).ToListAsync(cancellationToken);

        var settled = 0;
        foreach (var id in unsent)
        {
            try
            {
                var refund = await db.Refunds.FirstAsync(r => r.Id == id, cancellationToken);
                var payment = await db.Payments.FirstAsync(p => p.Id == refund.PaymentId, cancellationToken);
                await SubmitAsync(payment, refund, manual: false, cancellationToken);
                settled += refund.Status == RefundStatus.Pending ? 0 : 1;
            }
            catch (DbUpdateConcurrencyException ex)
            {
                db.ClearChangeTracker();
                LogRetryFailed(ex, id);
            }
        }

        foreach (var item in waiting)
        {
            try
            {
                var remote = await razorpay.GetRefundAsync(item.RazorpayRefundId!, cancellationToken);
                await ApplyRazorpayRefundAsync(remote, cancellationToken);
                settled += remote.Status == "pending" ? 0 : 1;
            }
            catch (Exception ex) when (ex is RazorpayException or DbUpdateConcurrencyException)
            {
                db.ClearChangeTracker();
                LogRetryFailed(ex, item.Id);
            }
        }

        return settled;
    }

    private async Task<Refund?> StartAsync(
        Guid paymentId, long? amountPaise, string reason, Guid? adminId, ActorType actor, Guid? actorId, bool manual, CancellationToken cancellationToken)
    {
        var payment = await db.Payments.FirstOrDefaultAsync(p => p.Id == paymentId, cancellationToken) ?? throw new NotFoundException(nameof(Payment));
        if (payment.Status == PaymentStatus.Refunded)
        {
            return manual ? throw new ConflictException("payment.nothing_to_refund", "This payment has already been refunded in full.") : null;
        }

        if (payment.Status is not (PaymentStatus.Captured or PaymentStatus.PartiallyRefunded) || payment.RazorpayPaymentId is null)
        {
            return manual ? throw new ConflictException("payment.not_refundable", "Only a captured payment can be refunded.") : null;
        }

        var refundable = payment.AmountPaise - payment.RefundRequestedPaise;
        if (refundable <= 0)
        {
            return manual ? throw new ConflictException("payment.nothing_to_refund", "This payment has already been refunded in full.") : null;
        }

        var amount = amountPaise ?? refundable;
        if (amount > refundable)
        {
            throw new ConflictException("payment.refund_too_large", "The refund is larger than what is left to refund.",
                $"At most {refundable} paise can be refunded.");
        }

        var refund = new Refund
        {
            PaymentId = payment.Id,
            AmountPaise = amount,
            Reason = Truncate(reason.Trim(), 500),
            InitiatedByAdminId = adminId,
        };
        db.Refunds.Add(refund);
        payment.RefundRequestedPaise += amount;
        audit.Record(actor, actorId, "payment.refund", nameof(Payment), payment.Id.ToString(),
            new { refundId = refund.Id, amountPaise = amount, reason = refund.Reason, automatic = !manual });
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ClearChangeTracker();
            throw new ConflictException("payment.busy", "This payment changed at the same moment. Try again.");
        }

        await SubmitAsync(payment, refund, manual, cancellationToken);
        return refund;
    }

    private async Task SubmitAsync(Payment payment, Refund refund, bool manual, CancellationToken cancellationToken)
    {
        var key = refund.Id.ToString("N");
        try
        {
            var notes = new Dictionary<string, string> { ["refundId"] = key, ["reason"] = Truncate(refund.Reason, 256) };
            var remote = await razorpay.CreateRefundAsync(payment.RazorpayPaymentId!, refund.AmountPaise, key, key, notes, cancellationToken);
            refund.RazorpayRefundId = remote.Id;
            refund.Error = null;
            Apply(payment, refund, remote.Status);
            await db.SaveChangesAsync(cancellationToken);
            if (refund.Status == RefundStatus.Processed)
            {
                await events.RefundProcessedAsync(refund.Id, cancellationToken);
            }
        }
        catch (RazorpayException ex)
        {
            refund.Error = Truncate(ex.Message, 500);
            if (manual)
            {
                Apply(payment, refund, "failed");
            }
            else
            {
                // Left pending: RetryPendingAsync asks again with the same idempotency key.
                refund.UpdatedAt = timeProvider.GetUtcNow();
            }

            await db.SaveChangesAsync(cancellationToken);
            LogRefundRejected(ex, refund.Id);
            if (manual)
            {
                throw new AppException(502, "payment.refund_failed", "Razorpay did not accept the refund.", ex.Message);
            }
        }
    }

    /// <summary>Moves a refund to Razorpay's status and keeps the payment's totals and status in step.</summary>
    internal void Apply(Payment payment, Refund refund, string remoteStatus)
    {
        var now = timeProvider.GetUtcNow();
        switch (remoteStatus)
        {
            case "processed" when refund.Status != RefundStatus.Processed:
                if (refund.Status == RefundStatus.Failed)
                {
                    payment.RefundRequestedPaise += refund.AmountPaise;
                }

                refund.Status = RefundStatus.Processed;
                refund.ProcessedAt = now;
                refund.Error = null;
                payment.RefundedPaise += refund.AmountPaise;
                break;
            case "failed" when refund.Status == RefundStatus.Pending:
                refund.Status = RefundStatus.Failed;
                payment.RefundRequestedPaise -= refund.AmountPaise;
                break;
        }

        payment.Status = payment.RefundedPaise >= payment.AmountPaise ? PaymentStatus.Refunded
            : payment.RefundedPaise > 0 ? PaymentStatus.PartiallyRefunded
            : payment.Status;
    }

    private static string Truncate(string value, int max) => value.Length <= max ? value : value[..max];

    [LoggerMessage(Level = LogLevel.Warning, Message = "Razorpay rejected refund {RefundId}")]
    private partial void LogRefundRejected(Exception exception, Guid refundId);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Retrying refund {RefundId} failed")]
    private partial void LogRetryFailed(Exception exception, Guid refundId);
}
