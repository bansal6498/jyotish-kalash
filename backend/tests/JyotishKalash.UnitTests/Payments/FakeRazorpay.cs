using JyotishKalash.Application.Payments;

namespace JyotishKalash.UnitTests.Payments;

/// <summary>In-memory Razorpay: orders, attempts the test adds, and refunds (processed at once unless told otherwise).</summary>
internal sealed class FakeRazorpay : IRazorpayClient
{
    private int _next;

    public List<(string OrderId, long Amount, string Receipt, IReadOnlyDictionary<string, string> Notes)> Orders { get; } = [];

    public Dictionary<string, List<RazorpayPayment>> Attempts { get; } = [];

    public List<(string PaymentId, long Amount, string IdempotencyKey, RazorpayRefund Refund)> Refunds { get; } = [];

    /// <summary>Status new refunds come back with.</summary>
    public string RefundStatus { get; set; } = "processed";

    /// <summary>When set, refund calls throw this.</summary>
    public RazorpayException? RefundError { get; set; }

    public RazorpayException? OrderError { get; set; }

    public Task<RazorpayOrder> CreateOrderAsync(long amountPaise, string currency, string receipt, IReadOnlyDictionary<string, string> notes, CancellationToken cancellationToken)
    {
        if (OrderError is not null)
        {
            throw OrderError;
        }

        var id = $"order_T{++_next:D6}";
        Orders.Add((id, amountPaise, receipt, notes));
        return Task.FromResult(new RazorpayOrder(id, amountPaise, currency, "created"));
    }

    public Task<IReadOnlyList<RazorpayPayment>> GetOrderPaymentsAsync(string orderId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<RazorpayPayment>>(Attempts.TryGetValue(orderId, out var list) ? list : []);

    public Task<RazorpayRefund> CreateRefundAsync(
        string paymentId, long amountPaise, string receipt, string idempotencyKey, IReadOnlyDictionary<string, string> notes, CancellationToken cancellationToken)
    {
        if (RefundError is not null)
        {
            throw RefundError;
        }

        var existing = Refunds.FirstOrDefault(r => r.IdempotencyKey == idempotencyKey);
        if (existing.Refund is not null)
        {
            return Task.FromResult(existing.Refund);
        }

        var refund = new RazorpayRefund($"rfnd_T{++_next:D6}", paymentId, amountPaise, RefundStatus, receipt);
        Refunds.Add((paymentId, amountPaise, idempotencyKey, refund));
        return Task.FromResult(refund);
    }

    public Task<RazorpayRefund> GetRefundAsync(string refundId, CancellationToken cancellationToken) =>
        Task.FromResult(Refunds.Single(r => r.Refund.Id == refundId).Refund with { Status = RefundStatus });

    public RazorpayPayment AddAttempt(string orderId, long amount, string status, string? error = null)
    {
        var attempt = new RazorpayPayment($"pay_T{++_next:D6}", orderId, amount, status, "upi", status == "captured", error is null ? null : "BAD_REQUEST_ERROR", error, DateTimeOffset.UtcNow);
        if (!Attempts.TryGetValue(orderId, out var list))
        {
            Attempts[orderId] = list = [];
        }

        list.Add(attempt);
        return attempt;
    }
}
