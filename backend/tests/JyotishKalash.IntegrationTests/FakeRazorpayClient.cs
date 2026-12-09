using System.Collections.Concurrent;
using JyotishKalash.Application.Payments;

namespace JyotishKalash.IntegrationTests;

/// <summary>Stands in for Razorpay: makes orders, keeps the attempts a test adds, and processes refunds at once.</summary>
public sealed class FakeRazorpayClient : IRazorpayClient
{
    private int _next;

    public ConcurrentDictionary<string, List<RazorpayPayment>> Attempts { get; } = new();

    public ConcurrentDictionary<string, RazorpayRefund> RefundsByKey { get; } = new();

    /// <summary>Status new refunds come back with.</summary>
    public string RefundStatus { get; set; } = "processed";

    public Task<RazorpayOrder> CreateOrderAsync(long amountPaise, string currency, string receipt, IReadOnlyDictionary<string, string> notes, CancellationToken cancellationToken) =>
        Task.FromResult(new RazorpayOrder($"order_I{Interlocked.Increment(ref _next):D8}", amountPaise, currency, "created"));

    public Task<IReadOnlyList<RazorpayPayment>> GetOrderPaymentsAsync(string orderId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<RazorpayPayment>>(Attempts.TryGetValue(orderId, out var list) ? [.. list] : []);

    public Task<RazorpayRefund> CreateRefundAsync(
        string paymentId, long amountPaise, string receipt, string idempotencyKey, IReadOnlyDictionary<string, string> notes, CancellationToken cancellationToken) =>
        Task.FromResult(RefundsByKey.GetOrAdd(idempotencyKey, _ =>
            new RazorpayRefund($"rfnd_I{Interlocked.Increment(ref _next):D8}", paymentId, amountPaise, RefundStatus, receipt)));

    public Task<RazorpayRefund> GetRefundAsync(string refundId, CancellationToken cancellationToken) =>
        Task.FromResult(RefundsByKey.Values.Single(r => r.Id == refundId));

    public RazorpayPayment Capture(string orderId, long amount)
    {
        var attempt = new RazorpayPayment($"pay_I{Interlocked.Increment(ref _next):D8}", orderId, amount, "captured", "card", true, null, null, DateTimeOffset.UtcNow);
        Attempts.AddOrUpdate(orderId, _ => [attempt], (_, list) => [.. list, attempt]);
        return attempt;
    }
}
