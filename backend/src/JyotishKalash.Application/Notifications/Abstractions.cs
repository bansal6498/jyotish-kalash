using JyotishKalash.Domain.Notifications;

namespace JyotishKalash.Application.Notifications;

/// <summary>Notification settings (<c>Notifications:*</c>).</summary>
public sealed class NotificationOptions
{
    public const string SectionName = "Notifications";

    /// <summary>Runs the reminder job. Turn off for one-off commands and tests.</summary>
    public bool RemindersEnabled { get; set; } = true;

    /// <summary>How often the reminder job looks for bookings that are due.</summary>
    public int ReminderSweepSeconds { get; set; } = 60;

    /// <summary>Base URL of the admin site, used for links in alert emails (empty: no link).</summary>
    public string AdminBaseUrl { get; set; } = string.Empty;
}

/// <summary>One push for one device.</summary>
/// <param name="Token">FCM registration token.</param>
/// <param name="Title">Title in the device's language.</param>
/// <param name="Body">Body in the device's language.</param>
/// <param name="Data">Strings the app reads when the notification is tapped (FCM data values must be strings).</param>
public sealed record PushMessage(string Token, string Title, string Body, IReadOnlyDictionary<string, string> Data);

public enum PushOutcome
{
    Sent,

    /// <summary>Firebase says the token is no longer valid (app uninstalled, token rotated). It is deleted.</summary>
    InvalidToken,

    /// <summary>Not sent; worth trying again later (outage, quota). The token is kept.</summary>
    Failed,
}

/// <summary>Sends push notifications. Implemented with the Firebase Admin SDK (FCM HTTP v1).</summary>
public interface IPushSender
{
    /// <summary>False when Firebase credentials are not set up; notifications are then only stored for the inbox.</summary>
    bool IsConfigured { get; }

    /// <summary>One outcome per message, in the same order. Never throws for a rejected message.</summary>
    Task<IReadOnlyList<PushOutcome>> SendAsync(IReadOnlyList<PushMessage> messages, CancellationToken cancellationToken);
}

/// <summary>A plain email, sent to staff (never to app users).</summary>
public sealed record EmailMessage(IReadOnlyList<string> To, string Subject, string TextBody);

public interface IEmailSender
{
    /// <summary>False when no SMTP server is set up; alert emails are then only logged.</summary>
    bool IsConfigured { get; }

    Task SendAsync(EmailMessage message, CancellationToken cancellationToken);
}

/// <summary>Title and body in both app languages.</summary>
public sealed record NotificationContent(string TitleEn, string TitleHi, string BodyEn, string BodyHi);

/// <summary>What to send. <paramref name="Data"/> carries the deep link (<c>path</c>) the app opens on tap.</summary>
public sealed record NotifyTemplate(
    NotificationType Type,
    NotificationCategory Category,
    NotificationContent Content,
    IReadOnlyDictionary<string, string>? Data = null,
    Guid? AnnouncementId = null);

/// <summary>One notification to one user. <paramref name="DedupeKey"/> makes the send happen once.</summary>
public sealed record NotifyRequest(Guid UserId, NotifyTemplate Template, string? DedupeKey = null);

public enum NotifySkipReason
{
    None,
    UserNotFound,
    OptedOut,
    Duplicate,
}

/// <param name="Stored">The inbox entry was created (so the send counts as done).</param>
/// <param name="PushesSent">Devices Firebase accepted the push for.</param>
/// <param name="Skipped">Why nothing was stored, when <paramref name="Stored"/> is false.</param>
public sealed record NotifyOutcome(bool Stored, int PushesSent, NotifySkipReason Skipped);

/// <param name="Recipients">Users who got an inbox entry.</param>
/// <param name="PushesSent">Devices Firebase accepted the push for.</param>
public sealed record BulkNotifyOutcome(int Recipients, int PushesSent);

/// <summary>
/// Sends a notification: checks the user's toggles, stores it for the in-app inbox, then pushes it to their devices in
/// each device's language. Push problems never fail the caller; an invalid token is deleted.
/// </summary>
public interface INotificationService
{
    Task<NotifyOutcome> NotifyAsync(NotifyRequest request, CancellationToken cancellationToken);

    /// <summary>The same notification to many users (announcements). Users who switched the category off are left out.</summary>
    Task<BulkNotifyOutcome> NotifyManyAsync(IReadOnlyCollection<Guid> userIds, NotifyTemplate content, CancellationToken cancellationToken);
}
