using System.Text.Json;
using System.Text.Json.Nodes;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Application.Payments;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Domain.Payments;

namespace JyotishKalash.Api.OpenApi;

/// <summary>Swagger examples for the consultation endpoints, built from the real DTOs.</summary>
internal static class ConsultationExamples
{
    private static readonly TimeSpan Ist = TimeSpan.FromMinutes(330);
    private static readonly Guid Id = Guid.Parse("0193a8f2-5c1e-7b3a-9d4e-2f6a8b1c3d5e");
    private static readonly Guid TypeId = Guid.Parse("0193a8f2-6d2f-7c4b-8e5f-3a7b9c2d4e6f");
    private static readonly DateTimeOffset Slot = new(2026, 12, 8, 10, 40, 0, Ist);
    private static readonly DateTimeOffset Booked = new(2026, 12, 6, 18, 5, 0, Ist);
    private const string Meet = "https://meet.google.com/abc-defg-hij";

    private static readonly ConsultationTypeDto Type = new(TypeId, "Video consultation", "वीडियो परामर्श", 30, ConsultationMode.Video, 2100_00);

    private static readonly MyBookingDto Booking = new(
        Id, "C-7K3M9Q", new BookingTypeDto(TypeId, Type.NameEn, Type.NameHi, 30), ConsultationMode.Video,
        Slot, Slot.AddMinutes(30), 2100_00, BookingStatus.Confirmed, "When is a good time to change jobs?",
        new BookingProfileDto(Id, "Priya Sharma", "Self"), "Pt. Ramesh Shastri", "पं. रमेश शास्त्री", Meet,
        Slot.AddMinutes(-15), null, true, Slot.AddHours(-24), true, Slot.AddHours(-12), 1, null, null, Booked,
        new PurposePaymentDto(Id, PaymentStatus.Captured, 2100_00, 0, false));

    private static readonly AdminBookingListItem ListItem = new(
        Id, "C-7K3M9Q", Id, "Priya Sharma", "+919876543210", Type.NameEn, Type.NameHi, ConsultationMode.Video,
        Slot, Slot.AddMinutes(30), 2100_00, BookingStatus.Confirmed, true);

    private static readonly AvailabilityWindowDto[] Week =
        [.. new[] { DayOfWeek.Monday, DayOfWeek.Tuesday }.Select(d => new AvailabilityWindowDto(d, new TimeOnly(10, 0), new TimeOnly(19, 0), true))];

    private static readonly BookingSettingsDto Settings = new(10, 2, 14, 10, 24, 12, 1, LatePaymentPolicy.ReconfirmIfFree);

    private static readonly BlockedPeriodDto Blocked = new(Id, new DateTimeOffset(2026, 12, 24, 0, 0, 0, Ist), new DateTimeOffset(2026, 12, 26, 0, 0, 0, Ist), "Travel");

    private static readonly Dictionary<Type, Func<object>> Examples = new()
    {
        [typeof(ConsultationCatalogDto)] = () => new ConsultationCatalogDto(
            new ConsultAstrologerDto(Id, "Pt. Ramesh Shastri", "पं. रमेश शास्त्री", "Vedic astrologer with 20 years of experience.", "20 वर्षों के अनुभव वाले वैदिक ज्योतिषी।", null, ["hi", "en"]),
            [Type with { Id = Id, NameEn = "Audio consultation", NameHi = "ऑडियो परामर्श", Mode = ConsultationMode.Audio }, Type],
            new BookingRulesDto(2, 14, 10, 24, 12, 1)),
        [typeof(ConsultationTypeDto)] = () => Type,
        [typeof(SlotDayDto)] = () => new SlotDayDto(DateOnly.FromDateTime(Slot.DateTime),
            [new SlotDto(Slot.AddMinutes(-40), Slot.AddMinutes(-10)), new SlotDto(Slot, Slot.AddMinutes(30))]),
        [typeof(SlotDto)] = () => new SlotDto(Slot, Slot.AddMinutes(30)),
        [typeof(CreateBookingRequest)] = () => new CreateBookingRequest(TypeId, Slot, Id, "When is a good time to change jobs?"),
        [typeof(RescheduleBookingRequest)] = () => new RescheduleBookingRequest(Slot.AddDays(1)),
        [typeof(CancelBookingRequest)] = () => new CancelBookingRequest("Travelling that day"),
        [typeof(MyBookingDto)] = () => Booking,
        [typeof(PagedResult<MyBookingDto>)] = () => new PagedResult<MyBookingDto>([Booking], 1, 20, 1),
        [typeof(AdminConsultationTypeDto)] = () => new AdminConsultationTypeDto(TypeId, Type.NameEn, Type.NameHi, 30, ConsultationMode.Video, 2100_00, true, 20),
        [typeof(SaveConsultationTypeRequest)] = () => new SaveConsultationTypeRequest(Type.NameEn, Type.NameHi, 30, ConsultationMode.Video, 2100_00, true, 20),
        [typeof(AvailabilityWindowDto)] = () => Week[0],
        [typeof(SaveAvailabilityRequest)] = () => new SaveAvailabilityRequest(Week),
        [typeof(BlockedPeriodDto)] = () => Blocked,
        [typeof(CreateBlockedPeriodRequest)] = () => new CreateBlockedPeriodRequest(Blocked.StartAt, Blocked.EndAt, "Travel"),
        [typeof(BlockedPeriodCreatedDto)] = () => new BlockedPeriodCreatedDto(Blocked, []),
        [typeof(BookingSettingsDto)] = () => Settings,
        [typeof(AdminBookingListItem)] = () => ListItem,
        [typeof(PagedResult<AdminBookingListItem>)] = () => new PagedResult<AdminBookingListItem>([ListItem], 1, 20, 1),
        [typeof(AdminBookingDetail)] = () => new AdminBookingDetail(
            ListItem, "priya@example.com", "When is a good time to change jobs?",
            new AdminBookingProfileDto(Id, "Priya Sharma", "Self", new DateOnly(1994, 8, 17), new TimeOnly(14, 35), "Kanpur, Uttar Pradesh",
                new BookingKundliSummary("sagittarius", "taurus", "rohini", 2, false)),
            Meet, "Asked about job change last year too.", null, 0, null, null, null, null, Booked,
            new PurposePaymentDto(Id, PaymentStatus.Captured, 2100_00, 0, false)),
        [typeof(SetMeetLinkRequest)] = () => new SetMeetLinkRequest(Meet),
        [typeof(SetAdminNotesRequest)] = () => new SetAdminNotesRequest("Asked about job change last year too."),
        [typeof(AdminCancelBookingRequest)] = () => new AdminCancelBookingRequest("The astrologer is unwell; we will call you to rebook."),
    };

    public static bool TryGet(Type type, out JsonNode? example)
    {
        example = Examples.TryGetValue(type, out var make)
            ? JsonSerializer.SerializeToNode(make(), type, AstroJson.Options)
            : null;
        return example is not null;
    }
}
