using System.Collections.Concurrent;
using JyotishKalash.Application.Notifications;

namespace JyotishKalash.IntegrationTests;

/// <summary>Records pushes instead of calling Firebase.</summary>
public sealed class FakePushSender : IPushSender
{
    public ConcurrentQueue<PushMessage> Sent { get; } = new();

    public bool IsConfigured => true;

    public Task<IReadOnlyList<PushOutcome>> SendAsync(IReadOnlyList<PushMessage> messages, CancellationToken cancellationToken)
    {
        foreach (var message in messages)
        {
            Sent.Enqueue(message);
        }

        IReadOnlyList<PushOutcome> outcomes = messages.Select(_ => PushOutcome.Sent).ToList();
        return Task.FromResult(outcomes);
    }
}

/// <summary>Records alert emails instead of calling an SMTP server.</summary>
public sealed class FakeEmailSender : IEmailSender
{
    public ConcurrentQueue<EmailMessage> Sent { get; } = new();

    public bool IsConfigured => true;

    public Task SendAsync(EmailMessage message, CancellationToken cancellationToken)
    {
        Sent.Enqueue(message);
        return Task.CompletedTask;
    }
}
