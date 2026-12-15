using JyotishKalash.Domain.Common;

namespace JyotishKalash.Domain.Notifications;

public enum DevicePlatform
{
    Android,
    Ios,
}

/// <summary>What a notification is about. Names stay within 20 characters (enums are stored as strings).</summary>
public enum NotificationType
{
    BookingConfirmed,
    MeetLinkAdded,
    Reminder24h,
    Reminder15m,
    BookingCancelled,
    BookingRescheduled,
    RefundProcessed,
    PaymentFailed,
    Announcement,
    OrderPaid,
    OrderShipped,
    OrderDelivered,
    OrderCancelled,
    PoojaBooked,
    PoojaPaid,
    PoojaScheduled,
    PoojaBalanceDue,
    PoojaCompleted,
    PoojaCancelled,
}

/// <summary>
/// The toggle a notification belongs to. Users switch categories on or off in settings; <see cref="Marketing"/> is off
/// until they opt in.
/// </summary>
public enum NotificationCategory
{
    Consultation,
    Payment,
    Updates,
    Marketing,
}

/// <summary>A phone that can receive push notifications (one FCM registration token).</summary>
public sealed class DeviceToken : Entity
{
    public Guid UserId { get; set; }

    /// <summary>The FCM registration token. Unique: a token that moves to another account is reassigned.</summary>
    public required string Token { get; set; }

    public DevicePlatform Platform { get; set; }

    public string? AppVersion { get; set; }

    /// <summary>The app language on this device when it last registered; picks the language of its pushes.</summary>
    public PreferredLanguage Language { get; set; } = PreferredLanguage.En;

    public DateTimeOffset LastSeenAt { get; set; }
}

/// <summary>One notification sent to one user, kept for the in-app inbox. Both languages are stored; the app shows its own.</summary>
public sealed class Notification : Entity
{
    public Guid UserId { get; set; }

    public NotificationType Type { get; set; }

    public NotificationCategory Category { get; set; }

    public required string TitleEn { get; set; }

    public required string TitleHi { get; set; }

    public required string BodyEn { get; set; }

    public required string BodyHi { get; set; }

    /// <summary>JSON object of strings the app uses to open the right screen, e.g. <c>{"path":"/consultations/…"}</c>.</summary>
    public string? DataJson { get; set; }

    /// <summary>
    /// Makes a send happen once: reminders, refunds and failed payments set it (e.g. <c>reminder24h:{bookingId}:{start}</c>)
    /// and the unique (UserId, DedupeKey) index refuses a second row, even from another API instance.
    /// </summary>
    public string? DedupeKey { get; set; }

    public Guid? AnnouncementId { get; set; }

    public DateTimeOffset SentAt { get; set; }

    public DateTimeOffset? ReadAt { get; set; }
}

/// <summary>Which categories a user wants. One row per user, created on the first change; no row means the defaults.</summary>
public sealed class NotificationPreference : Entity
{
    public Guid UserId { get; set; }

    public bool Consultation { get; set; } = true;

    public bool Payment { get; set; } = true;

    public bool Updates { get; set; } = true;

    /// <summary>Offers and promotions. Off by default.</summary>
    public bool Marketing { get; set; }
}

public enum AnnouncementAudience
{
    All,
    Language,
}

/// <summary>An announcement the owner sent from admin to all users, or to the users of one language.</summary>
public sealed class Announcement : Entity
{
    public required string TitleEn { get; set; }

    public required string TitleHi { get; set; }

    public required string BodyEn { get; set; }

    public required string BodyHi { get; set; }

    public AnnouncementAudience Audience { get; set; }

    /// <summary>Set when <see cref="Audience"/> is <see cref="AnnouncementAudience.Language"/>.</summary>
    public PreferredLanguage? Language { get; set; }

    /// <summary><see cref="NotificationCategory.Updates"/> (on by default) or <see cref="NotificationCategory.Marketing"/> (opt-in).</summary>
    public NotificationCategory Category { get; set; } = NotificationCategory.Updates;

    public Guid SentByAdminId { get; set; }

    public DateTimeOffset SentAt { get; set; }

    /// <summary>Users who got it in their inbox.</summary>
    public int RecipientCount { get; set; }

    /// <summary>Devices FCM accepted it for.</summary>
    public int PushCount { get; set; }
}
