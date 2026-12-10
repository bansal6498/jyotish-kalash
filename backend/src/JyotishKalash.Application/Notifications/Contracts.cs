using FluentValidation;
using JyotishKalash.Domain.Common;
using JyotishKalash.Domain.Notifications;

namespace JyotishKalash.Application.Notifications;

// ---------- App: devices ----------

/// <summary>Registers this phone for push notifications. Sent on every app start and whenever the language or token changes.</summary>
/// <param name="Token">FCM registration token.</param>
/// <param name="Platform">android or ios.</param>
/// <param name="AppVersion">App version, e.g. 0.1.0.</param>
/// <param name="Language">The app language on this phone (en or hi); pushes to this phone use it, and it becomes the account's language.</param>
public sealed record RegisterDeviceRequest(string Token, DevicePlatform Platform, string? AppVersion, PreferredLanguage Language);

public sealed class RegisterDeviceRequestValidator : AbstractValidator<RegisterDeviceRequest>
{
    public RegisterDeviceRequestValidator()
    {
        // FCM tokens are URL-safe: letters, digits, colon, dash, underscore.
        RuleFor(x => x.Token).NotEmpty().MaximumLength(512).Matches("^[A-Za-z0-9:_-]+$");
        RuleFor(x => x.Platform).IsInEnum();
        RuleFor(x => x.AppVersion).MaximumLength(20).Matches(@"^[0-9A-Za-z.+-]+$").When(x => !string.IsNullOrEmpty(x.AppVersion));
        RuleFor(x => x.Language).IsInEnum();
    }
}

// ---------- App: inbox ----------

/// <summary>A notification in the in-app inbox. Both languages are returned; the app shows its own.</summary>
/// <param name="Id">Notification id.</param>
/// <param name="Type">What happened.</param>
/// <param name="Category">The settings toggle it belongs to.</param>
/// <param name="TitleEn">Title (English).</param>
/// <param name="TitleHi">Title (Hindi).</param>
/// <param name="BodyEn">Text (English).</param>
/// <param name="BodyHi">Text (Hindi).</param>
/// <param name="Path">Expo Router path to open on tap, e.g. <c>/consultations/…</c>.</param>
/// <param name="SentAt">Sent at (IST).</param>
/// <param name="ReadAt">Read at (IST); null while unread.</param>
public sealed record NotificationDto(
    Guid Id,
    NotificationType Type,
    NotificationCategory Category,
    string TitleEn,
    string TitleHi,
    string BodyEn,
    string BodyHi,
    string? Path,
    DateTimeOffset SentAt,
    DateTimeOffset? ReadAt);

/// <summary>Inbox paging; newest first.</summary>
public sealed record MyNotificationsQuery
{
    /// <example>1</example>
    public int Page { get; init; } = 1;

    /// <example>20</example>
    public int PageSize { get; init; } = 20;

    /// <summary>Only unread ones.</summary>
    public bool UnreadOnly { get; init; }
}

public sealed class MyNotificationsQueryValidator : AbstractValidator<MyNotificationsQuery>
{
    public MyNotificationsQueryValidator()
    {
        RuleFor(x => x.Page).GreaterThanOrEqualTo(1);
        RuleFor(x => x.PageSize).InclusiveBetween(1, 100);
    }
}

/// <param name="Count">Unread notifications (for the badge).</param>
public sealed record UnreadCountDto(int Count);

/// <summary>Which categories the user wants. Marketing is off until switched on.</summary>
/// <param name="Consultation">Booking confirmations, Meet link, reminders, cancellations.</param>
/// <param name="Payment">Failed payments and refunds.</param>
/// <param name="Updates">Service news from the astrologer.</param>
/// <param name="Marketing">Offers and promotions.</param>
public sealed record NotificationSettingsDto(bool Consultation, bool Payment, bool Updates, bool Marketing);

// ---------- Admin: announcements ----------

/// <summary>An announcement to send (or preview). Audience <c>language</c> needs <c>language</c>.</summary>
/// <param name="TitleEn">Title (English).</param>
/// <param name="TitleHi">Title (Hindi).</param>
/// <param name="BodyEn">Text (English).</param>
/// <param name="BodyHi">Text (Hindi).</param>
/// <param name="Audience">all or language.</param>
/// <param name="Language">en or hi, when the audience is a language.</param>
/// <param name="Category">updates (service news, on by default) or marketing (offers, opt-in only).</param>
public sealed record AnnouncementRequest(
    string TitleEn,
    string TitleHi,
    string BodyEn,
    string BodyHi,
    AnnouncementAudience Audience,
    PreferredLanguage? Language,
    NotificationCategory Category);

public sealed class AnnouncementRequestValidator : AbstractValidator<AnnouncementRequest>
{
    public const int MaxTitle = 80;
    public const int MaxBody = 300;

    public AnnouncementRequestValidator()
    {
        RuleFor(x => x.TitleEn).NotEmpty().MaximumLength(MaxTitle);
        RuleFor(x => x.TitleHi).NotEmpty().MaximumLength(MaxTitle);
        RuleFor(x => x.BodyEn).NotEmpty().MaximumLength(MaxBody);
        RuleFor(x => x.BodyHi).NotEmpty().MaximumLength(MaxBody);
        RuleFor(x => x.Audience).IsInEnum();
        RuleFor(x => x.Language).NotNull().IsInEnum().When(x => x.Audience == AnnouncementAudience.Language)
            .WithMessage("Choose the language.");
        RuleFor(x => x.Language).Null().When(x => x.Audience == AnnouncementAudience.All)
            .WithMessage("A language is only for the language audience.");
        RuleFor(x => x.Category).Must(c => c is NotificationCategory.Updates or NotificationCategory.Marketing)
            .WithMessage("An announcement is either updates or marketing.");
    }
}

/// <summary>Who an announcement would reach.</summary>
/// <param name="Matching">Active users in the audience.</param>
/// <param name="Recipients">Of those, the users who have this category switched on (they get it in their inbox).</param>
/// <param name="OptedOut">Users in the audience who switched this category off.</param>
/// <param name="Devices">Phones that will receive the push.</param>
public sealed record AnnouncementPreviewDto(int Matching, int Recipients, int OptedOut, int Devices);

/// <summary>A sent announcement.</summary>
/// <param name="Id">Announcement id.</param>
/// <param name="TitleEn">Title (English).</param>
/// <param name="TitleHi">Title (Hindi).</param>
/// <param name="BodyEn">Text (English).</param>
/// <param name="BodyHi">Text (Hindi).</param>
/// <param name="Audience">all or language.</param>
/// <param name="Language">en or hi for the language audience.</param>
/// <param name="Category">updates or marketing.</param>
/// <param name="SentBy">Name of the admin who sent it.</param>
/// <param name="SentAt">Sent at (IST).</param>
/// <param name="RecipientCount">Users who got it in their inbox.</param>
/// <param name="PushCount">Phones the push was accepted for.</param>
public sealed record AnnouncementDto(
    Guid Id,
    string TitleEn,
    string TitleHi,
    string BodyEn,
    string BodyHi,
    AnnouncementAudience Audience,
    PreferredLanguage? Language,
    NotificationCategory Category,
    string? SentBy,
    DateTimeOffset SentAt,
    int RecipientCount,
    int PushCount);

public sealed record AnnouncementsQuery
{
    /// <example>1</example>
    public int Page { get; init; } = 1;

    /// <example>20</example>
    public int PageSize { get; init; } = 20;
}

public sealed class AnnouncementsQueryValidator : AbstractValidator<AnnouncementsQuery>
{
    public AnnouncementsQueryValidator()
    {
        RuleFor(x => x.Page).GreaterThanOrEqualTo(1);
        RuleFor(x => x.PageSize).InclusiveBetween(1, 100);
    }
}

/// <summary>Which categories are on when a user has not chosen.</summary>
public static class NotificationRules
{
    public static bool IsEnabled(NotificationPreference? preference, NotificationCategory category) => category switch
    {
        NotificationCategory.Consultation => preference?.Consultation ?? true,
        NotificationCategory.Payment => preference?.Payment ?? true,
        NotificationCategory.Updates => preference?.Updates ?? true,
        NotificationCategory.Marketing => preference?.Marketing ?? false,
        _ => false,
    };

    public static NotificationSettingsDto ToDto(NotificationPreference? preference) => new(
        IsEnabled(preference, NotificationCategory.Consultation),
        IsEnabled(preference, NotificationCategory.Payment),
        IsEnabled(preference, NotificationCategory.Updates),
        IsEnabled(preference, NotificationCategory.Marketing));
}
