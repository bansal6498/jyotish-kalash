using System.Text.Json;
using System.Text.Json.Nodes;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Poojas;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Poojas;

namespace JyotishKalash.Api.OpenApi;

/// <summary>Swagger examples for the pooja endpoints, built from the real DTOs.</summary>
internal static class PoojaExamples
{
    private static readonly TimeSpan Ist = TimeSpan.FromMinutes(330);
    private static readonly Guid PoojaId = Guid.Parse("0193b0b2-1a2b-7c3d-8e4f-5a6b7c8d9e01");
    private static readonly Guid PlaceId = Guid.Parse("0193b0b2-2b3c-7d4e-9f5a-6b7c8d9e0f12");
    private static readonly Guid BookingId = Guid.Parse("0193b0b2-3c4d-7e5f-8a6b-7c8d9e0f1a23");
    private static readonly Guid PaymentId = Guid.Parse("0193b0b2-4d5e-7f6a-9b7c-8d9e0f1a2b34");
    private static readonly Guid UserId = Guid.Parse("0193b0b2-5e6f-7a7b-8c8d-9e0f1a2b3c45");
    private static readonly DateTimeOffset Booked = new(2026, 12, 15, 10, 20, 0, Ist);
    private const string Image = "https://cdn.jyotishkalash.in/uploads/rudrabhishek.jpg";

    private static readonly PoojaPlaceDto Place = new(PlaceId, "Kashi Vishwanath, Varanasi", "काशी विश्वनाथ, वाराणसी", 5100_00);

    private static readonly PoojaParticipant Participant = new(
        "Rahul Sharma", new DateOnly(1990, 4, 12), "06:45", "Kanpur", "Suresh Sharma", "Ramesh Sharma", "Bharadwaj");

    private static readonly PoojaListItemDto ListItem = new(PoojaId, "Rudrabhishek", "रुद्राभिषेक", Image, 5100_00, "About 2 hours", "लगभग 2 घंटे", 2);

    private static readonly PoojaDto Pooja = new(
        PoojaId, "Rudrabhishek", "रुद्राभिषेक", "Abhishek of Lord Shiva with Vedic mantras.", "वैदिक मंत्रों के साथ भगवान शिव का अभिषेक।",
        "Peace, health and removal of obstacles.", "शांति, स्वास्थ्य और बाधाओं का निवारण।", Image, "About 2 hours", "लगभग 2 घंटे", [Place],
        false, 50, 20, 5, 2);

    private static readonly PoojaBookingDto Booking = new(
        BookingId, "P-7K3M9Q", PoojaBookingStatus.Scheduled, PoojaId, PlaceId, "Rudrabhishek", "रुद्राभिषेक", "Kashi Vishwanath, Varanasi",
        "काशी विश्वनाथ, वाराणसी", Image, [Participant], "For good health of the family", new DateOnly(2026, 12, 20), new DateOnly(2026, 12, 21),
        "6:15–7:30 am", 5100_00, false, 0, 5100_00, 0, 0, false, true, 20, 1020_00, null, false, true, null,
        [new PoojaBookingPaymentDto(PaymentId, 5100_00, 0, PaymentStatus.Captured, "JK/2026-27/000051", Booked.AddMinutes(2))],
        Booked, null);

    private static readonly PoojaBookingListItemDto ListBooking = new(
        BookingId, "P-7K3M9Q", PoojaBookingStatus.Scheduled, "Rudrabhishek", "रुद्राभिषेक", "Kashi Vishwanath, Varanasi", "काशी विश्वनाथ, वाराणसी", Image,
        new DateOnly(2026, 12, 21), 5100_00, 0, Booked);

    private static readonly AdminPoojaDto AdminPooja = new(
        PoojaId, "Rudrabhishek", "रुद्राभिषेक", "Abhishek of Lord Shiva with Vedic mantras.", "वैदिक मंत्रों के साथ भगवान शिव का अभिषेक।",
        "Peace, health and removal of obstacles.", "शांति, स्वास्थ्य और बाधाओं का निवारण।", Image, "About 2 hours", "लगभग 2 घंटे", 5100_00,
        false, 50, 20, 5, 0, true, [new AdminPoojaPlaceDto(PlaceId, "Kashi Vishwanath, Varanasi", "काशी विश्वनाथ, वाराणसी", null, 0, true)], 3);

    private static readonly AdminPoojaBookingListItem AdminListItem = new(
        BookingId, "P-7K3M9Q", PoojaBookingStatus.FullyPaid, UserId, "Rahul Sharma", "Rudrabhishek", "Kashi Vishwanath, Varanasi",
        new DateOnly(2026, 12, 20), null, null, 1, 5100_00, 5100_00, Booked);

    private static readonly Dictionary<Type, Func<object>> Examples = new()
    {
        [typeof(PoojaListItemDto)] = () => ListItem,
        [typeof(IReadOnlyList<PoojaListItemDto>)] = () => new[] { ListItem },
        [typeof(PoojaDto)] = () => Pooja,
        [typeof(PoojaPlaceDto)] = () => Place,
        [typeof(PoojaParticipant)] = () => Participant,
        [typeof(CreatePoojaBookingRequest)] = () => new CreatePoojaBookingRequest(PoojaId, PlaceId, [Participant], "For good health of the family", new DateOnly(2026, 12, 20)),
        [typeof(RebookPoojaRequest)] = () => new RebookPoojaRequest(null, new DateOnly(2027, 3, 1)),
        [typeof(CancelPoojaBookingRequest)] = () => new CancelPoojaBookingRequest("Travelling on that date"),
        [typeof(PoojaBookingDto)] = () => Booking,
        [typeof(PoojaBookingListItemDto)] = () => ListBooking,
        [typeof(PagedResult<PoojaBookingListItemDto>)] = () => new PagedResult<PoojaBookingListItemDto>([ListBooking], 1, 20, 1),
        [typeof(PoojaBookingPaymentDto)] = () => Booking.Payments[0],
        [typeof(AdminPoojaDto)] = () => AdminPooja,
        [typeof(IReadOnlyList<AdminPoojaDto>)] = () => new[] { AdminPooja },
        [typeof(SavePoojaRequest)] = () => new SavePoojaRequest(
            "Rudrabhishek", "रुद्राभिषेक", "Abhishek of Lord Shiva with Vedic mantras.", "वैदिक मंत्रों के साथ भगवान शिव का अभिषेक।",
            "Peace, health and removal of obstacles.", "शांति, स्वास्थ्य और बाधाओं का निवारण।", Image, "About 2 hours", "लगभग 2 घंटे", 5100_00,
            true, 50, 20, 5, 0, true,
            [new SavePoojaPlaceRequest(PlaceId, "Kashi Vishwanath, Varanasi", "काशी विश्वनाथ, वाराणसी"), new SavePoojaPlaceRequest(null, "Mahakaleshwar, Ujjain", "महाकालेश्वर, उज्जैन", 7100_00)]),
        [typeof(AdminPoojaBookingListItem)] = () => AdminListItem,
        [typeof(PagedResult<AdminPoojaBookingListItem>)] = () => new PagedResult<AdminPoojaBookingListItem>([AdminListItem], 1, 50, 1),
        [typeof(AdminPoojaBookingDto)] = () => new AdminPoojaBookingDto(
            Booking, UserId, "Rahul Sharma", "+919876543210", "Pandit ji confirmed", null, new DateOnly(2026, 12, 17), true, false, false, true),
        [typeof(SchedulePoojaRequest)] = () => new SchedulePoojaRequest(new DateOnly(2026, 12, 21), "6:15–7:30 am"),
        [typeof(CompletePoojaRequest)] = () => new CompletePoojaRequest(),
        [typeof(AdminCancelPoojaRequest)] = () => new AdminCancelPoojaRequest("Temple closed for renovation"),
        [typeof(UpdatePoojaNotesRequest)] = () => new UpdatePoojaNotesRequest("Pandit ji confirmed"),
    };

    public static bool TryGet(Type type, out JsonNode? example)
    {
        example = Examples.TryGetValue(type, out var make)
            ? JsonSerializer.SerializeToNode(make(), type, AstroJson.Options)
            : null;
        return example is not null;
    }
}
