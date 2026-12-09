using FluentValidation;
using JyotishKalash.Domain.Payments;

namespace JyotishKalash.Application.Payments;

// ---------- App ----------

/// <summary>Start paying for something. The server works out the amount.</summary>
/// <param name="PurposeType">consultation (shopOrder and pooja come later).</param>
/// <param name="PurposeId">The booking (or order) id.</param>
public sealed record CreatePaymentRequest(PaymentPurposeType PurposeType, Guid PurposeId);

public sealed class CreatePaymentRequestValidator : AbstractValidator<CreatePaymentRequest>
{
    public CreatePaymentRequestValidator()
    {
        RuleFor(x => x.PurposeType).IsInEnum();
        RuleFor(x => x.PurposeId).NotEmpty();
    }
}

/// <summary>Everything the app passes to Razorpay Checkout. Contains no secret.</summary>
/// <param name="PaymentId">Our payment id.</param>
/// <param name="KeyId">Razorpay key id (public).</param>
/// <param name="OrderId">Razorpay order id (<c>order_…</c>).</param>
/// <param name="AmountPaise">Amount in paise, set by the server.</param>
/// <param name="Currency">INR.</param>
/// <param name="Name">Business name shown in checkout.</param>
/// <param name="Description">What is being paid for.</param>
/// <param name="Prefill">The user's details for the checkout form.</param>
public sealed record CheckoutDto(Guid PaymentId, string KeyId, string OrderId, long AmountPaise, string Currency, string Name, string Description, CheckoutPrefillDto Prefill);

/// <param name="Name">User's name.</param>
/// <param name="Email">User's email.</param>
/// <param name="Contact">User's phone (E.164).</param>
public sealed record CheckoutPrefillDto(string? Name, string? Email, string Contact);

/// <summary>What Razorpay Checkout returned to the app. Only the server's signature check makes it count.</summary>
/// <param name="RazorpayOrderId">razorpay_order_id.</param>
/// <param name="RazorpayPaymentId">razorpay_payment_id.</param>
/// <param name="RazorpaySignature">razorpay_signature (64 hex characters).</param>
public sealed record VerifyPaymentRequest(string RazorpayOrderId, string RazorpayPaymentId, string RazorpaySignature);

public sealed class VerifyPaymentRequestValidator : AbstractValidator<VerifyPaymentRequest>
{
    public VerifyPaymentRequestValidator()
    {
        RuleFor(x => x.RazorpayOrderId).NotEmpty().MaximumLength(40).Matches("^order_[A-Za-z0-9]+$");
        RuleFor(x => x.RazorpayPaymentId).NotEmpty().MaximumLength(40).Matches("^pay_[A-Za-z0-9]+$");
        RuleFor(x => x.RazorpaySignature).NotEmpty().Length(64).Matches("^[0-9a-fA-F]+$");
    }
}

/// <summary>A payment as the user sees it.</summary>
/// <param name="Id">Payment id.</param>
/// <param name="PurposeType">What it paid for.</param>
/// <param name="PurposeId">The booking (or order) id.</param>
/// <param name="Description">What it paid for, as text.</param>
/// <param name="AmountPaise">Amount in paise.</param>
/// <param name="Currency">INR.</param>
/// <param name="Status">created, authorized, captured, failed, refunded or partiallyRefunded.</param>
/// <param name="Method">upi, card, netbanking, wallet…</param>
/// <param name="RefundedPaise">Refunded so far.</param>
/// <param name="RefundPending">A refund is on its way.</param>
/// <param name="InvoiceNumber">Receipt number once paid.</param>
/// <param name="CreatedAt">Started at (IST).</param>
/// <param name="CapturedAt">Paid at (IST).</param>
public sealed record MyPaymentDto(
    Guid Id,
    PaymentPurposeType PurposeType,
    Guid PurposeId,
    string Description,
    long AmountPaise,
    string Currency,
    PaymentStatus Status,
    string? Method,
    long RefundedPaise,
    bool RefundPending,
    string? InvoiceNumber,
    DateTimeOffset CreatedAt,
    DateTimeOffset? CapturedAt);

/// <summary>A payment with its receipt and refunds.</summary>
/// <param name="Payment">The payment.</param>
/// <param name="Receipt">Seller details for the receipt; null until paid.</param>
/// <param name="Refunds">Refunds, newest first.</param>
public sealed record MyPaymentDetailDto(MyPaymentDto Payment, ReceiptDto? Receipt, IReadOnlyList<MyRefundDto> Refunds);

/// <param name="InvoiceNumber">Receipt number.</param>
/// <param name="SellerName">Seller's legal name.</param>
/// <param name="SellerAddress">Seller's address.</param>
/// <param name="Gstin">Seller's GSTIN.</param>
public sealed record ReceiptDto(string? InvoiceNumber, string? SellerName, string? SellerAddress, string? Gstin);

/// <param name="AmountPaise">Refund amount.</param>
/// <param name="Status">pending, processed or failed.</param>
/// <param name="CreatedAt">Started at (IST).</param>
/// <param name="ProcessedAt">Processed at (IST).</param>
public sealed record MyRefundDto(long AmountPaise, RefundStatus Status, DateTimeOffset CreatedAt, DateTimeOffset? ProcessedAt);

/// <summary>Paging for my payments.</summary>
public sealed record MyPaymentsQuery
{
    /// <example>1</example>
    public int Page { get; init; } = 1;

    /// <example>20</example>
    public int PageSize { get; init; } = 20;
}

public sealed class MyPaymentsQueryValidator : AbstractValidator<MyPaymentsQuery>
{
    public MyPaymentsQueryValidator()
    {
        RuleFor(x => x.Page).GreaterThanOrEqualTo(1);
        RuleFor(x => x.PageSize).InclusiveBetween(1, 100);
    }
}

// ---------- Admin ----------

/// <summary>Admin payments list: by created date (IST), status, purpose, and search (receipt, Razorpay id, user name or phone digits).</summary>
public sealed record AdminPaymentsQuery
{
    /// <example>2026-12-01</example>
    public DateOnly? From { get; init; }

    /// <example>2026-12-31</example>
    public DateOnly? To { get; init; }

    public PaymentStatus? Status { get; init; }

    public PaymentPurposeType? PurposeType { get; init; }

    /// <example>pay_</example>
    public string? Search { get; init; }

    public int Page { get; init; } = 1;

    public int PageSize { get; init; } = 20;
}

public sealed class AdminPaymentsQueryValidator : AbstractValidator<AdminPaymentsQuery>
{
    public AdminPaymentsQueryValidator()
    {
        RuleFor(x => x.Page).GreaterThanOrEqualTo(1);
        RuleFor(x => x.PageSize).InclusiveBetween(1, 100);
        RuleFor(x => x.Status).IsInEnum();
        RuleFor(x => x.PurposeType).IsInEnum();
        RuleFor(x => x.Search).MaximumLength(100);
        RuleFor(x => x.To).GreaterThanOrEqualTo(x => x.From).When(x => x.From is not null && x.To is not null);
    }
}

/// <summary>A payment row in admin.</summary>
/// <param name="Id">Payment id.</param>
/// <param name="PurposeType">What it paid for.</param>
/// <param name="PurposeId">Booking (or order) id.</param>
/// <param name="PurposeReference">Booking number (or order number).</param>
/// <param name="Description">What it paid for, as text.</param>
/// <param name="UserId">Payer.</param>
/// <param name="UserName">Payer's name.</param>
/// <param name="UserPhone">Payer's phone.</param>
/// <param name="AmountPaise">Amount.</param>
/// <param name="RefundedPaise">Refunded (processed).</param>
/// <param name="Status">Status.</param>
/// <param name="Method">upi, card…</param>
/// <param name="RazorpayOrderId">order_…</param>
/// <param name="RazorpayPaymentId">pay_…</param>
/// <param name="InvoiceNumber">Receipt number.</param>
/// <param name="CreatedAt">Started at (IST).</param>
/// <param name="CapturedAt">Paid at (IST).</param>
public sealed record AdminPaymentListItem(
    Guid Id,
    PaymentPurposeType PurposeType,
    Guid PurposeId,
    string? PurposeReference,
    string Description,
    Guid UserId,
    string? UserName,
    string UserPhone,
    long AmountPaise,
    long RefundedPaise,
    PaymentStatus Status,
    string? Method,
    string RazorpayOrderId,
    string? RazorpayPaymentId,
    string? InvoiceNumber,
    DateTimeOffset CreatedAt,
    DateTimeOffset? CapturedAt);

/// <summary>Payment detail with refunds.</summary>
/// <param name="Payment">The payment.</param>
/// <param name="FailureReason">Razorpay's reason for the last failed attempt.</param>
/// <param name="FulfilledAt">When the booking (or order) accepted the payment.</param>
/// <param name="RefundablePaise">What can still be refunded.</param>
/// <param name="Refunds">Refunds, newest first.</param>
public sealed record AdminPaymentDetail(AdminPaymentListItem Payment, string? FailureReason, DateTimeOffset? FulfilledAt, long RefundablePaise, IReadOnlyList<AdminRefundDto> Refunds);

/// <param name="Id">Refund id.</param>
/// <param name="AmountPaise">Amount.</param>
/// <param name="Status">pending, processed or failed.</param>
/// <param name="RazorpayRefundId">rfnd_…</param>
/// <param name="Reason">Why.</param>
/// <param name="InitiatedBy">Owner's name, or null for automatic and Dashboard refunds.</param>
/// <param name="Error">Last error from Razorpay.</param>
/// <param name="CreatedAt">Started at (IST).</param>
/// <param name="ProcessedAt">Processed at (IST).</param>
public sealed record AdminRefundDto(Guid Id, long AmountPaise, RefundStatus Status, string? RazorpayRefundId, string Reason, string? InitiatedBy, string? Error, DateTimeOffset CreatedAt, DateTimeOffset? ProcessedAt);

/// <summary>Refund a captured payment, fully or in part.</summary>
/// <param name="AmountPaise">Amount in paise (at least 100); null refunds everything still refundable.</param>
/// <param name="Reason">Why (kept in the audit log and sent to Razorpay as a note).</param>
public sealed record CreateRefundRequest(long? AmountPaise, string Reason);

public sealed class CreateRefundRequestValidator : AbstractValidator<CreateRefundRequest>
{
    public CreateRefundRequestValidator()
    {
        RuleFor(x => x.AmountPaise).GreaterThanOrEqualTo(100).When(x => x.AmountPaise is not null)
            .WithMessage("A refund must be at least ₹1.");
        RuleFor(x => x.Reason).NotEmpty().MaximumLength(500);
    }
}

/// <summary>Daily totals for an IST date range (default: the last 30 days).</summary>
public sealed record PaymentSummaryQuery
{
    /// <example>2026-12-01</example>
    public DateOnly? From { get; init; }

    /// <example>2026-12-31</example>
    public DateOnly? To { get; init; }
}

public sealed class PaymentSummaryQueryValidator : AbstractValidator<PaymentSummaryQuery>
{
    public PaymentSummaryQueryValidator() =>
        RuleFor(x => x).Must(x => x.From is null || x.To is null || (x.To >= x.From && x.To.Value.DayNumber - x.From.Value.DayNumber <= 366))
            .WithMessage("Choose a range of at most one year.");
}

/// <summary>Money in and out by IST day.</summary>
/// <param name="From">First day.</param>
/// <param name="To">Last day.</param>
/// <param name="Totals">Totals for the range.</param>
/// <param name="Today">Totals for today (IST).</param>
/// <param name="ThisMonth">Totals for this calendar month (IST).</param>
/// <param name="Days">One row per day in the range, oldest first.</param>
public sealed record PaymentSummaryDto(DateOnly From, DateOnly To, PaymentTotalsDto Totals, PaymentTotalsDto Today, PaymentTotalsDto ThisMonth, IReadOnlyList<PaymentDayDto> Days);

/// <param name="CapturedPaise">Payments received.</param>
/// <param name="RefundedPaise">Refunds processed.</param>
/// <param name="NetPaise">Received minus refunded.</param>
/// <param name="PaymentCount">Number of payments received.</param>
public sealed record PaymentTotalsDto(long CapturedPaise, long RefundedPaise, long NetPaise, int PaymentCount);

/// <param name="Date">IST date.</param>
/// <param name="Totals">That day's totals.</param>
public sealed record PaymentDayDto(DateOnly Date, PaymentTotalsDto Totals);

/// <summary>A payment as shown on a booking.</summary>
/// <param name="Id">Payment id.</param>
/// <param name="Status">Status.</param>
/// <param name="AmountPaise">Amount.</param>
/// <param name="RefundedPaise">Refunded (processed).</param>
/// <param name="RefundPending">A refund is on its way.</param>
public sealed record PurposePaymentDto(Guid Id, PaymentStatus Status, long AmountPaise, long RefundedPaise, bool RefundPending);
