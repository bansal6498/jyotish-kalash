using System.Text.Json;
using System.Text.Json.Nodes;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Domain.Common;
using JyotishKalash.Domain.Notifications;

namespace JyotishKalash.Api.OpenApi;

/// <summary>Swagger examples for the notification endpoints, built from the real DTOs.</summary>
internal static class NotificationExamples
{
    private static readonly TimeSpan Ist = TimeSpan.FromMinutes(330);
    private static readonly Guid Id = Guid.Parse("0193a8f2-5c1e-7b3a-9d4e-2f6a8b1c3d5e");
    private static readonly Guid BookingId = Guid.Parse("0193a8f2-6d2f-7c4b-8e5f-3a7b9c2d4e6f");
    private static readonly DateTimeOffset Sent = new(2026, 12, 14, 16, 15, 0, Ist);

    private static readonly NotificationDto Mine = new(
        Id, NotificationType.Reminder15m, NotificationCategory.Consultation,
        "Your consultation starts in 15 minutes", "15 मिनट में आपका परामर्श शुरू होगा",
        "Your Video consultation starts at 4:30 PM. Tap to join.", "आपका वीडियो परामर्श शाम 4:30 बजे शुरू होगा। जुड़ने के लिए टैप करें।",
        $"/consultations/{BookingId}", Sent, null);

    private static readonly AnnouncementDto Sent1 = new(
        Id, "Diwali timings", "दीवाली का समय", "The astrologer is available all week.", "ज्योतिषी पूरे सप्ताह उपलब्ध हैं।",
        AnnouncementAudience.Language, PreferredLanguage.Hi, NotificationCategory.Updates, "Owner", Sent, 1240, 1102);

    private static readonly Dictionary<Type, Func<object>> Examples = new()
    {
        [typeof(RegisterDeviceRequest)] = () => new RegisterDeviceRequest("fXc3kQ9tR2yH8wP4nL6sJ1fA0eQ9uR3iKo:APA91bE", DevicePlatform.Android, "0.1.0", PreferredLanguage.Hi),
        [typeof(NotificationDto)] = () => Mine,
        [typeof(PagedResult<NotificationDto>)] = () => new PagedResult<NotificationDto>([Mine], 1, 20, 1),
        [typeof(UnreadCountDto)] = () => new UnreadCountDto(3),
        [typeof(NotificationSettingsDto)] = () => new NotificationSettingsDto(true, true, true, false),
        [typeof(AnnouncementRequest)] = () => new AnnouncementRequest(
            "Diwali timings", "दीवाली का समय", "The astrologer is available all week.", "ज्योतिषी पूरे सप्ताह उपलब्ध हैं।",
            AnnouncementAudience.Language, PreferredLanguage.Hi, NotificationCategory.Updates),
        [typeof(AnnouncementPreviewDto)] = () => new AnnouncementPreviewDto(1300, 1240, 60, 1410),
        [typeof(AnnouncementDto)] = () => Sent1,
        [typeof(PagedResult<AnnouncementDto>)] = () => new PagedResult<AnnouncementDto>([Sent1], 1, 20, 1),
    };

    public static bool TryGet(Type type, out JsonNode? example)
    {
        example = Examples.TryGetValue(type, out var make)
            ? JsonSerializer.SerializeToNode(make(), type, AstroJson.Options)
            : null;
        return example is not null;
    }
}
