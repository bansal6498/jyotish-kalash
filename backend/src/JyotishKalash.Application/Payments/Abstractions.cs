using System.Security.Cryptography;
using System.Text;
using JyotishKalash.Domain.Payments;

namespace JyotishKalash.Application.Payments;

/// <summary><c>Payments</c> configuration section. Secrets come from user-secrets locally and Key Vault in Azure.</summary>
public sealed class PaymentOptions
{
    public const string SectionName = "Payments";

    /// <summary>Razorpay key id (<c>rzp_test_…</c> or <c>rzp_live_…</c>). Public: the app gets it with each order.</summary>
    public string KeyId { get; set; } = string.Empty;

    /// <summary>Razorpay key secret. Server only.</summary>
    public string KeySecret { get; set; } = string.Empty;

    /// <summary>Secret set on the Razorpay Dashboard webhook. Server only.</summary>
    public string WebhookSecret { get; set; } = string.Empty;

    public string BaseUrl { get; set; } = "https://api.razorpay.com/v1/";

    public int TimeoutSeconds { get; set; } = 15;

    /// <summary>Name shown at the top of the checkout.</summary>
    public string CheckoutName { get; set; } = "Jyotish Kalash";

    /// <summary>Receipt numbers look like <c>{InvoicePrefix}/2026-27/000042</c>.</summary>
    public string InvoicePrefix { get; set; } = "JK";

    /// <summary>How often the reconciliation job runs.</summary>
    public int ReconcileIntervalMinutes { get; set; } = 15;

    /// <summary>Unsettled payments older than this are checked against Razorpay.</summary>
    public int ReconcileAfterMinutes { get; set; } = 10;

    /// <summary>Unsettled payments older than this are no longer checked (the order is abandoned).</summary>
    public int ReconcileWindowHours { get; set; } = 48;

    /// <summary>Turns the background jobs (reconciliation, webhook retries) off, e.g. in tests.</summary>
    public bool JobsEnabled { get; set; } = true;

    public bool IsConfigured => KeyId.Length > 0 && KeySecret.Length > 0;
}

/// <summary>Razorpay's Orders, Payments and Refunds APIs. Implemented in Infrastructure.</summary>
public interface IRazorpayClient
{
    /// <summary><c>POST /orders</c>. <paramref name="receipt"/> ≤ 40 chars; at most 15 notes.</summary>
    Task<RazorpayOrder> CreateOrderAsync(long amountPaise, string currency, string receipt, IReadOnlyDictionary<string, string> notes, CancellationToken cancellationToken);

    /// <summary><c>GET /orders/{id}/payments</c>: every attempt on the order.</summary>
    Task<IReadOnlyList<RazorpayPayment>> GetOrderPaymentsAsync(string orderId, CancellationToken cancellationToken);

    /// <summary><c>POST /payments/{id}/refund</c>, with <c>X-Refund-Idempotency</c> so a retry never refunds twice.</summary>
    Task<RazorpayRefund> CreateRefundAsync(string paymentId, long amountPaise, string receipt, string idempotencyKey, IReadOnlyDictionary<string, string> notes, CancellationToken cancellationToken);

    /// <summary><c>GET /refunds/{id}</c>.</summary>
    Task<RazorpayRefund> GetRefundAsync(string refundId, CancellationToken cancellationToken);
}

/// <summary>An order. Status: created, attempted, paid.</summary>
public sealed record RazorpayOrder(string Id, long Amount, string Currency, string Status);

/// <summary>A payment attempt. Status: created, authorized, captured, refunded, failed.</summary>
public sealed record RazorpayPayment(
    string Id,
    string? OrderId,
    long Amount,
    string Status,
    string? Method,
    bool Captured,
    string? ErrorCode,
    string? ErrorDescription,
    DateTimeOffset CreatedAt);

/// <summary>A refund. Status: pending, processed, failed.</summary>
public sealed record RazorpayRefund(string Id, string PaymentId, long Amount, string Status, string? Receipt);

/// <summary>Razorpay answered with an error (4xx/5xx) or could not be reached.</summary>
public sealed class RazorpayException(string message, int? statusCode = null, string? code = null, Exception? inner = null)
    : Exception(message, inner)
{
    public int? StatusCode { get; } = statusCode;

    public string? Code { get; } = code;
}

/// <summary>What a payment pays for: prices it on the server and fulfils it once captured.</summary>
public interface IPaymentPurposeHandler
{
    PaymentPurposeType PurposeType { get; }

    /// <summary>
    /// True when one purpose is paid in several parts (a pooja advance, then the balance). Each part is then quoted
    /// separately and another paid payment does not block a new one; the handler itself must refuse an overpayment.
    /// </summary>
    bool AllowsSeveralPayments => false;

    /// <summary>The server price for <paramref name="purposeId"/>, or a 404/409 if the user cannot pay for it now.</summary>
    Task<PaymentQuote> QuoteAsync(Guid userId, Guid purposeId, CancellationToken cancellationToken);

    /// <summary>
    /// Called once the payment is captured. Must be idempotent (it is retried if the process stops half-way).
    /// Returns a refund reason when the purpose can no longer be fulfilled (e.g. the slot was taken).
    /// </summary>
    Task<CaptureOutcome> OnCapturedAsync(Payment payment, CancellationToken cancellationToken);
}

/// <summary>Server price and the line shown in checkout and history.</summary>
public sealed record PaymentQuote(long AmountPaise, string Description);

/// <summary>Result of fulfilling a captured payment.</summary>
public sealed record CaptureOutcome(bool Fulfilled, string? RefundReason)
{
    public static CaptureOutcome Done { get; } = new(true, null);

    public static CaptureOutcome Refund(string reason) => new(false, reason);
}

/// <summary>Gives the next receipt number atomically.</summary>
public interface IInvoiceNumbers
{
    Task<string> NextAsync(DateTimeOffset capturedAt, CancellationToken cancellationToken);
}

/// <summary>Razorpay signatures: HMAC-SHA256, lowercase hex.</summary>
public static class RazorpaySignature
{
    /// <summary>
    /// Checkout signature: HMAC-SHA256 of <c>{order_id}|{razorpay_payment_id}</c> with the key secret. The order id must be
    /// the one we stored, never the one the app sent back.
    /// </summary>
    public static bool IsValidPayment(string orderId, string paymentId, string? signature, string keySecret) =>
        Matches(Encoding.UTF8.GetBytes($"{orderId}|{paymentId}"), signature, keySecret);

    /// <summary>Webhook signature (<c>X-Razorpay-Signature</c>): HMAC-SHA256 of the raw body with the webhook secret.</summary>
    public static bool IsValidWebhook(ReadOnlySpan<byte> rawBody, string? signature, string webhookSecret) =>
        Matches(rawBody, signature, webhookSecret);

    public static string Compute(ReadOnlySpan<byte> message, string secret) =>
        Convert.ToHexStringLower(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), message));

    private static bool Matches(ReadOnlySpan<byte> message, string? signature, string secret)
    {
        if (string.IsNullOrEmpty(secret) || string.IsNullOrWhiteSpace(signature) || signature.Length != 64)
        {
            return false;
        }

        var expected = Encoding.ASCII.GetBytes(Compute(message, secret));
        var actual = Encoding.ASCII.GetBytes(signature.Trim().ToLowerInvariant());
        return CryptographicOperations.FixedTimeEquals(expected, actual);
    }
}
