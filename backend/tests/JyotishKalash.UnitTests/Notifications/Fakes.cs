using JyotishKalash.Application.Notifications;

namespace JyotishKalash.UnitTests.Notifications;

/// <summary>Records which events the business flows raised.</summary>
internal sealed class RecordingEvents : INotificationEvents
{
    public List<string> Calls { get; } = [];

    public Task BookingConfirmedAsync(Guid bookingId, CancellationToken cancellationToken) => Record("confirmed", bookingId);

    public Task MeetLinkAddedAsync(Guid bookingId, CancellationToken cancellationToken) => Record("meet-link", bookingId);

    public Task BookingCancelledAsync(Guid bookingId, bool byAstrologer, CancellationToken cancellationToken) => Record(byAstrologer ? "cancelled-by-astrologer" : "cancelled-by-user", bookingId);

    public Task BookingRescheduledAsync(Guid bookingId, CancellationToken cancellationToken) => Record("rescheduled", bookingId);

    public Task RefundProcessedAsync(Guid refundId, CancellationToken cancellationToken) => Record("refund", refundId);

    public Task PaymentFailedAsync(Guid paymentId, CancellationToken cancellationToken) => Record("payment-failed", paymentId);

    public Task ShopOrderPaidAsync(Guid orderId, CancellationToken cancellationToken) => Record("order-paid", orderId);

    public Task ShopOrderProgressedAsync(Guid orderId, CancellationToken cancellationToken) => Record("order-progressed", orderId);

    public Task ShopOrderCancelledAsync(Guid orderId, bool byAdmin, CancellationToken cancellationToken) => Record(byAdmin ? "order-cancelled-by-admin" : "order-cancelled", orderId);

    private Task Record(string name, Guid id)
    {
        Calls.Add($"{name}:{id}");
        return Task.CompletedTask;
    }
}

/// <summary>Records pushes and answers with a chosen outcome per token.</summary>
internal sealed class FakePushSender : IPushSender
{
    public bool IsConfigured { get; set; } = true;

    public List<PushMessage> Sent { get; } = [];

    public HashSet<string> InvalidTokens { get; } = [];

    public Task<IReadOnlyList<PushOutcome>> SendAsync(IReadOnlyList<PushMessage> messages, CancellationToken cancellationToken)
    {
        Sent.AddRange(messages);
        IReadOnlyList<PushOutcome> outcomes = messages.Select(m => InvalidTokens.Contains(m.Token) ? PushOutcome.InvalidToken : PushOutcome.Sent).ToList();
        return Task.FromResult(outcomes);
    }
}

internal sealed class FakeEmailSender : IEmailSender
{
    public bool IsConfigured { get; set; } = true;

    public List<EmailMessage> Sent { get; } = [];

    public Task SendAsync(EmailMessage message, CancellationToken cancellationToken)
    {
        Sent.Add(message);
        return Task.CompletedTask;
    }
}
