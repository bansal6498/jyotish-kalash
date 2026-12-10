using FirebaseAdmin.Messaging;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Infrastructure.Auth;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Infrastructure.Notifications;

/// <summary>
/// Sends pushes with the Firebase Admin SDK, which calls the FCM HTTP v1 API (<c>FirebaseMessaging.SendEachAsync</c>,
/// up to 500 messages per call). Each message is a notification message, so Android and iOS show it themselves when the
/// app is closed or in the background; the data map tells the app which screen to open when it is tapped.
/// </summary>
public sealed partial class FcmPushSender(IOptions<FirebaseOptions> options, ILogger<FcmPushSender> logger) : IPushSender
{
    private const int BatchSize = 500;

    private readonly Lazy<FirebaseMessaging> _messaging = new(
        () => FirebaseMessaging.GetMessaging(FirebaseAppProvider.GetOrCreate(options.Value)),
        LazyThreadSafetyMode.ExecutionAndPublication);

    public bool IsConfigured => FirebaseAppProvider.IsConfigured(options.Value);

    public async Task<IReadOnlyList<PushOutcome>> SendAsync(IReadOnlyList<PushMessage> messages, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(messages);

        var outcomes = new List<PushOutcome>(messages.Count);
        foreach (var batch in messages.Chunk(BatchSize))
        {
            try
            {
                var response = await _messaging.Value.SendEachAsync(batch.Select(ToMessage).ToList(), cancellationToken);
                outcomes.AddRange(response.Responses.Select(Classify));
            }
            catch (Exception ex) when (ex is FirebaseMessagingException or HttpRequestException or InvalidOperationException)
            {
                // The whole call failed (no credentials, FCM down): none of this batch went out.
                LogBatchFailed(ex, batch.Length);
                outcomes.AddRange(batch.Select(_ => PushOutcome.Failed));
            }
        }

        return outcomes;
    }

    // Message.Token is deprecated in favour of Fid, but FCM still accepts registration tokens and the app's
    // messaging().getToken() returns one (checked in the FCM docs, 2026-12-10; no removal date given).
#pragma warning disable CS0618
    private static Message ToMessage(PushMessage message) => new()
    {
        Token = message.Token,
#pragma warning restore CS0618
        Notification = new FirebaseAdmin.Messaging.Notification { Title = message.Title, Body = message.Body },
        Data = message.Data.ToDictionary(kv => kv.Key, kv => kv.Value),
        Android = new AndroidConfig { Priority = Priority.High },
        Apns = new ApnsConfig { Aps = new Aps { Sound = "default" } },
    };

    private PushOutcome Classify(SendResponse response)
    {
        if (response.IsSuccess)
        {
            return PushOutcome.Sent;
        }

        var error = response.Exception;
        switch (error?.MessagingErrorCode)
        {
            case MessagingErrorCode.Unregistered:
                return PushOutcome.InvalidToken;
            case MessagingErrorCode.InvalidArgument when error.Message.Contains("registration token", StringComparison.OrdinalIgnoreCase):
                // FCM uses INVALID_ARGUMENT for a malformed token as well as for a bad payload; only the first is the token's fault.
                return PushOutcome.InvalidToken;
            default:
                LogMessageFailed(error?.MessagingErrorCode?.ToString() ?? "unknown");
                return PushOutcome.Failed;
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "FCM send of {Count} message(s) failed")]
    private partial void LogBatchFailed(Exception exception, int count);

    [LoggerMessage(Level = LogLevel.Warning, Message = "FCM rejected a message ({ErrorCode})")]
    private partial void LogMessageFailed(string errorCode);
}
