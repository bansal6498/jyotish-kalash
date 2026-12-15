using JyotishKalash.Domain.Common;

namespace JyotishKalash.Domain.Payments;

/// <summary>What a payment pays for. Each purpose has its own handler that prices it and fulfils it.</summary>
public enum PaymentPurposeType
{
    Consultation,
    ShopOrder,
    Pooja,
}

/// <summary>
/// <see cref="Created"/> (Razorpay order made) → <see cref="Captured"/> (money taken, confirmed by the server) →
/// <see cref="PartiallyRefunded"/> / <see cref="Refunded"/>. <see cref="Authorized"/> while Razorpay holds but has not
/// captured; <see cref="Failed"/> when the last attempt failed (a later attempt on the same order can still capture).
/// </summary>
public enum PaymentStatus
{
    Created,
    Authorized,
    Captured,
    Failed,
    Refunded,
    PartiallyRefunded,
}

public enum RefundStatus
{
    /// <summary>Asked of Razorpay (or about to be); not yet processed.</summary>
    Pending,
    Processed,
    Failed,
}

/// <summary>One Razorpay order for one purpose. Amounts are paise; the amount is set by the server, never by the app.</summary>
public sealed class Payment : Entity
{
    public Guid UserId { get; set; }

    public PaymentPurposeType PurposeType { get; set; }

    public Guid PurposeId { get; set; }

    public long AmountPaise { get; set; }

    public string Currency { get; set; } = "INR";

    /// <summary>Short text shown in checkout and history, e.g. "Video consultation C-7K3M9Q".</summary>
    public required string Description { get; set; }

    public required string RazorpayOrderId { get; set; }

    /// <summary>The payment that captured (or the latest attempt while not captured).</summary>
    public string? RazorpayPaymentId { get; set; }

    public PaymentStatus Status { get; set; } = PaymentStatus.Created;

    /// <summary>Razorpay method: upi, card, netbanking, wallet, emi.</summary>
    public string? Method { get; set; }

    public string? FailureReason { get; set; }

    public DateTimeOffset? CapturedAt { get; set; }

    /// <summary>When the purpose handler accepted the capture (booking confirmed, or refunded because it could not be).</summary>
    public DateTimeOffset? FulfilledAt { get; set; }

    /// <summary>Sum of processed refunds.</summary>
    public long RefundedPaise { get; set; }

    /// <summary>Sum of refunds asked for and not failed (pending + processed); guards against refunding more than was paid.</summary>
    public long RefundRequestedPaise { get; set; }

    /// <summary>Receipt number, given when captured, e.g. <c>JK/2026-27/000042</c>.</summary>
    public string? InvoiceNumber { get; set; }

    /// <summary>When the reconciliation job last asked Razorpay about this payment.</summary>
    public DateTimeOffset? LastCheckedAt { get; set; }

    /// <summary>Optimistic concurrency: two settlers (verify, webhook, job) can never both fulfil the purpose.</summary>
    public byte[] RowVersion { get; set; } = [];

    public List<Refund> Refunds { get; } = [];

    public bool IsPaid => Status is PaymentStatus.Captured or PaymentStatus.PartiallyRefunded or PaymentStatus.Refunded;
}

/// <summary>A full or partial refund of a captured payment.</summary>
public sealed class Refund : Entity
{
    public Guid PaymentId { get; set; }

    public long AmountPaise { get; set; }

    /// <summary>Null until Razorpay accepted the request.</summary>
    public string? RazorpayRefundId { get; set; }

    public RefundStatus Status { get; set; } = RefundStatus.Pending;

    public required string Reason { get; set; }

    /// <summary>The owner who refunded; null for automatic refunds (cancellations, late payments) and Dashboard refunds.</summary>
    public Guid? InitiatedByAdminId { get; set; }

    /// <summary>Last error from Razorpay, if any.</summary>
    public string? Error { get; set; }

    public DateTimeOffset? ProcessedAt { get; set; }
}

/// <summary>A received webhook. The unique <see cref="EventId"/> makes processing idempotent.</summary>
public sealed class WebhookEvent : Entity
{
    public required string Provider { get; set; }

    public required string EventId { get; set; }

    public required string EventType { get; set; }

    public required string PayloadJson { get; set; }

    public DateTimeOffset ReceivedAt { get; set; }

    public DateTimeOffset? ProcessedAt { get; set; }

    public int Attempts { get; set; }

    public string? Error { get; set; }
}

/// <summary>Receipt numbers, one running series per Indian financial year (April–March).</summary>
public sealed class InvoiceSequence
{
    /// <summary>E.g. <c>2026-27</c>.</summary>
    public required string FinancialYear { get; set; }

    public long LastNumber { get; set; }
}
