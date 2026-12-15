using System.Net;
using System.Net.Http.Json;
using System.Text;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Payments;
using JyotishKalash.Application.Poojas;
using JyotishKalash.Domain.Notifications;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Poojas;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace JyotishKalash.IntegrationTests;

/// <summary>Pooja end to end against SQL Server with a fake Razorpay. Each test makes its own pooja through the admin API.</summary>
public sealed class PoojaTests(ApiFactory factory)
{
    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;

    private static readonly PoojaParticipant Rahul = new("Rahul Sharma", new DateOnly(1990, 4, 12), "06:45", "Kanpur", "Suresh Sharma", "Ramesh Sharma", "Bharadwaj");

    private static DateOnly TodayIst => DateOnly.FromDateTime(DateTimeOffset.UtcNow.ToOffset(TimeSpan.FromMinutes(330)).DateTime);

    private async Task<HttpClient> UserAsync()
    {
        var client = factory.CreateClient();
        var login = await client.LoginUserAsync(TestClient.UniquePhone(), _ct);
        return client.WithToken(login.Tokens.AccessToken);
    }

    private async Task<HttpClient> OwnerAsync()
    {
        var client = factory.CreateClient();
        var login = await client.LoginAdminAsync(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword, _ct);
        return client.WithToken(login.Tokens.AccessToken);
    }

    private async Task<AdminPoojaDto> PoojaAsync(HttpClient owner, bool advance = false)
    {
        var request = new SavePoojaRequest(
            "Rudrabhishek", "रुद्राभिषेक", "Abhishek of Lord Shiva", "भगवान शिव का अभिषेक", null, null, null, "About 2 hours", "लगभग 2 घंटे",
            5100_00, advance, 40, 20, 5, 0, true,
            [new SavePoojaPlaceRequest(null, "Kashi Vishwanath, Varanasi", "काशी विश्वनाथ, वाराणसी"), new SavePoojaPlaceRequest(null, "Mahakaleshwar, Ujjain", "महाकालेश्वर, उज्जैन", 7100_00)]);
        var response = await owner.PostAsJsonAsync("/api/v1/admin/poojas", request, TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<AdminPoojaDto>(TestClient.Json, _ct))!;
    }

    private async Task<PoojaBookingDto> BookAsync(HttpClient client, AdminPoojaDto pooja, bool payAdvance = false, int place = 0)
    {
        var response = await client.PostAsJsonAsync("/api/v1/pooja-bookings",
            new CreatePoojaBookingRequest(pooja.Id, pooja.Places[place].Id, [Rahul, Rahul with { Name = "Priya Sharma" }], "Good health", null, payAdvance), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<PoojaBookingDto>(TestClient.Json, _ct))!;
    }

    /// <summary>Takes the money at the fake Razorpay and verifies it with a valid signature.</summary>
    private async Task<CheckoutDto> PayAsync(HttpClient client, HttpResponseMessage checkoutResponse)
    {
        Assert.Equal(HttpStatusCode.OK, checkoutResponse.StatusCode);
        var checkout = (await checkoutResponse.Content.ReadFromJsonAsync<CheckoutDto>(TestClient.Json, _ct))!;
        var attempt = factory.Razorpay.Capture(checkout.OrderId, checkout.AmountPaise);
        var signature = RazorpaySignature.Compute(Encoding.UTF8.GetBytes($"{checkout.OrderId}|{attempt.Id}"), ApiFactory.RazorpayKeySecret);
        var verify = await client.PostAsJsonAsync("/api/v1/payments/verify", new VerifyPaymentRequest(checkout.OrderId, attempt.Id, signature), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.OK, verify.StatusCode);
        return checkout;
    }

    private async Task<CheckoutDto> PayFirstAsync(HttpClient client, Guid bookingId) =>
        await PayAsync(client, await client.PostAsJsonAsync("/api/v1/payments", new CreatePaymentRequest(PaymentPurposeType.Pooja, bookingId), TestClient.Json, _ct));

    private async Task<CheckoutDto> PayBalanceAsync(HttpClient client, Guid bookingId) =>
        await PayAsync(client, await client.PostAsync($"/api/v1/me/pooja-bookings/{bookingId}/pay-balance", null, _ct));

    private Task<PoojaBookingDto?> MineAsync(HttpClient client, Guid id) =>
        client.GetFromJsonAsync<PoojaBookingDto>($"/api/v1/me/pooja-bookings/{id}", TestClient.Json, _ct);

    /// <summary>Pretends the booking was made days ago, so today can be its pooja date (the API's clock is the real one).</summary>
    private async Task BackdateAsync(Guid bookingId, int days)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.PoojaBookings.Where(b => b.Id == bookingId).ExecuteUpdateAsync(s => s.SetProperty(b => b.CreatedAt, b => b.CreatedAt.AddDays(-days)), _ct);
    }

    [Fact]
    public async Task A_new_database_gets_placeholder_poojas_to_try()
    {
        using var anonymous = factory.CreateClient();
        var list = await anonymous.GetFromJsonAsync<List<PoojaListItemDto>>("/api/v1/poojas", TestClient.Json, _ct);
        var jaap = Assert.Single(list!, p => p.NameEn == "Maha Mrityunjaya Jaap");
        Assert.Equal(5100_00, jaap.FromPricePaise);
        Assert.Equal(1, jaap.PlaceCount);
        Assert.Contains(list!, p => p.NameEn == "Navgraha Shanti");
    }

    [Fact]
    public async Task Catalogue_shows_places_with_their_prices()
    {
        using var owner = await OwnerAsync();
        var pooja = await PoojaAsync(owner);
        using var anonymous = factory.CreateClient();

        var list = await anonymous.GetFromJsonAsync<List<PoojaListItemDto>>("/api/v1/poojas", TestClient.Json, _ct);
        var item = Assert.Single(list!, p => p.Id == pooja.Id);
        Assert.Equal(5100_00, item.FromPricePaise);
        Assert.Equal(2, item.PlaceCount);

        var detail = await anonymous.GetFromJsonAsync<PoojaDto>($"/api/v1/poojas/{pooja.Id}", TestClient.Json, _ct);
        Assert.Equal("रुद्राभिषेक", detail!.NameHi);
        Assert.Equal([5100_00, 7100_00], detail.Places.Select(p => p.PricePaise));
        Assert.False(detail.AdvanceEnabled);
        Assert.Equal(20, detail.CancellationFeePercent);
    }

    [Fact]
    public async Task Book_with_advance_then_pay_balance_later_is_fully_paid()
    {
        using var owner = await OwnerAsync();
        var pooja = await PoojaAsync(owner, advance: true);
        using var client = await UserAsync();

        var booking = await BookAsync(client, pooja, payAdvance: true);
        Assert.Equal(PoojaBookingStatus.PendingPayment, booking.Status);
        Assert.Equal(2040_00, booking.AdvancePaise); // 40% of ₹5,100

        var advance = await PayFirstAsync(client, booking.Id);
        Assert.Equal(2040_00, advance.AmountPaise);
        var afterAdvance = await MineAsync(client, booking.Id);
        Assert.Equal(PoojaBookingStatus.AdvancePaid, afterAdvance!.Status);
        Assert.Equal(3060_00, afterAdvance.BalancePaise);

        var balance = await PayBalanceAsync(client, booking.Id);
        Assert.Equal(3060_00, balance.AmountPaise);

        var paid = await MineAsync(client, booking.Id);
        Assert.Equal(PoojaBookingStatus.FullyPaid, paid!.Status);
        Assert.Equal(5100_00, paid.PaidPaise);
        Assert.Equal(0, paid.BalancePaise);
        Assert.Equal(2, paid.Payments.Count);
        Assert.All(paid.Payments, p => Assert.Equal(PaymentStatus.Captured, p.Status));

        var again = await client.PostAsync($"/api/v1/me/pooja-bookings/{booking.Id}/pay-balance", null, _ct);
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var userId = await db.PoojaBookings.AsNoTracking().Where(b => b.Id == booking.Id).Select(b => b.UserId).FirstAsync(_ct);
        var types = await db.Notifications.AsNoTracking().Where(n => n.UserId == userId).Select(n => n.Type).ToListAsync(_ct);
        Assert.Contains(NotificationType.PoojaBooked, types);
        Assert.Contains(NotificationType.PoojaPaid, types);
    }

    [Fact]
    public async Task Balance_can_also_be_paid_through_the_payments_endpoint_as_the_app_does()
    {
        using var owner = await OwnerAsync();
        var pooja = await PoojaAsync(owner, advance: true);
        using var client = await UserAsync();
        var booking = await BookAsync(client, pooja, payAdvance: true);

        Assert.Equal(2040_00, (await PayFirstAsync(client, booking.Id)).AmountPaise);
        Assert.Equal(3060_00, (await PayFirstAsync(client, booking.Id)).AmountPaise);

        var paid = await MineAsync(client, booking.Id);
        Assert.Equal(PoojaBookingStatus.FullyPaid, paid!.Status);
        Assert.Equal(2, paid.Payments.Count);

        var third = await client.PostAsJsonAsync("/api/v1/payments", new CreatePaymentRequest(PaymentPurposeType.Pooja, booking.Id), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Conflict, third.StatusCode);
    }

    [Fact]
    public async Task Full_payment_only_by_default()
    {
        using var owner = await OwnerAsync();
        var pooja = await PoojaAsync(owner);
        using var client = await UserAsync();

        var response = await client.PostAsJsonAsync("/api/v1/pooja-bookings",
            new CreatePoojaBookingRequest(pooja.Id, pooja.Places[0].Id, [Rahul], null, null, PayAdvance: true), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Missing_participant_details_are_rejected()
    {
        using var owner = await OwnerAsync();
        var pooja = await PoojaAsync(owner);
        using var client = await UserAsync();

        var response = await client.PostAsJsonAsync("/api/v1/pooja-bookings",
            new CreatePoojaBookingRequest(pooja.Id, pooja.Places[0].Id, [Rahul with { Gotra = "", BirthTime = "25:00" }]), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadAsStringAsync(_ct);
        Assert.Contains("Gotra", problem, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("BirthTime", problem, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Certificate_after_completion_notifies_the_user_and_is_private()
    {
        using var owner = await OwnerAsync();
        var pooja = await PoojaAsync(owner);
        using var client = await UserAsync();
        using var other = await UserAsync();
        var booking = await BookAsync(client, pooja);
        await PayFirstAsync(client, booking.Id);

        var early = await client.GetAsync($"/api/v1/me/pooja-bookings/{booking.Id}/certificate", _ct);
        Assert.Equal(HttpStatusCode.Conflict, early.StatusCode);

        await BackdateAsync(booking.Id, 3);
        var schedule = await owner.PostAsJsonAsync($"/api/v1/admin/pooja-bookings/{booking.Id}/schedule", new SchedulePoojaRequest(TodayIst, "6:15–7:30 am"), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.OK, schedule.StatusCode);
        var complete = await owner.PostAsJsonAsync($"/api/v1/admin/pooja-bookings/{booking.Id}/complete", new CompletePoojaRequest(), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.OK, complete.StatusCode);

        var mine = await MineAsync(client, booking.Id);
        Assert.Equal(PoojaBookingStatus.Completed, mine!.Status);
        Assert.True(mine.CertificateAvailable);

        var certificate = await client.GetAsync($"/api/v1/me/pooja-bookings/{booking.Id}/certificate", _ct);
        Assert.Equal(HttpStatusCode.OK, certificate.StatusCode);
        Assert.Equal("text/html", certificate.Content.Headers.ContentType?.MediaType);
        var html = await certificate.Content.ReadAsStringAsync(_ct);
        Assert.Contains("Priya Sharma", html, StringComparison.Ordinal);
        Assert.Contains("काशी विश्वनाथ", html, StringComparison.Ordinal);

        var stolen = await other.GetAsync($"/api/v1/me/pooja-bookings/{booking.Id}/certificate", _ct);
        Assert.Equal(HttpStatusCode.NotFound, stolen.StatusCode);
        using var anonymous = factory.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync($"/api/v1/me/pooja-bookings/{booking.Id}/certificate", _ct)).StatusCode);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var types = await db.Notifications.AsNoTracking().Where(n => n.UserId == db.PoojaBookings.Where(b => b.Id == booking.Id).Select(b => b.UserId).First())
            .Select(n => n.Type).ToListAsync(_ct);
        Assert.Contains(NotificationType.PoojaBooked, types);
        Assert.Contains(NotificationType.PoojaScheduled, types);
        Assert.Contains(NotificationType.PoojaCompleted, types);
    }

    [Fact]
    public async Task Rebook_creates_a_new_booking_with_the_same_participants()
    {
        using var owner = await OwnerAsync();
        var pooja = await PoojaAsync(owner);
        using var client = await UserAsync();
        var booking = await BookAsync(client, pooja, place: 1);
        await PayFirstAsync(client, booking.Id);

        var response = await client.PostAsJsonAsync($"/api/v1/me/pooja-bookings/{booking.Id}/rebook", new RebookPoojaRequest(), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var again = (await response.Content.ReadFromJsonAsync<PoojaBookingDto>(TestClient.Json, _ct))!;

        Assert.NotEqual(booking.Id, again.Id);
        Assert.Equal(PoojaBookingStatus.PendingPayment, again.Status);
        Assert.Equal(booking.Participants, again.Participants);
        Assert.Equal(booking.PlaceId, again.PlaceId);
        Assert.Equal(7100_00, again.PricePaise);

        var list = await client.GetFromJsonAsync<PagedResult<PoojaBookingListItemDto>>("/api/v1/me/pooja-bookings", TestClient.Json, _ct);
        Assert.Equal(2, list!.TotalCount);
    }

    [Fact]
    public async Task User_cancel_refunds_minus_the_fee()
    {
        using var owner = await OwnerAsync();
        var pooja = await PoojaAsync(owner);
        using var client = await UserAsync();
        var booking = await BookAsync(client, pooja);
        await PayFirstAsync(client, booking.Id);

        var response = await client.PostAsJsonAsync($"/api/v1/me/pooja-bookings/{booking.Id}/cancel", new CancelPoojaBookingRequest("Travelling"), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var cancelled = (await response.Content.ReadFromJsonAsync<PoojaBookingDto>(TestClient.Json, _ct))!;
        Assert.Equal(PoojaBookingStatus.Refunded, cancelled.Status);
        Assert.Equal(1020_00, cancelled.CancellationFeePaise);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var refunded = await db.Payments.AsNoTracking().Where(p => p.PurposeType == PaymentPurposeType.Pooja && p.PurposeId == booking.Id)
            .SumAsync(p => p.RefundRequestedPaise, _ct);
        Assert.Equal(4080_00, refunded);
    }

    [Fact]
    public async Task Admin_queues_list_bookings_awaiting_a_date_and_by_date()
    {
        using var owner = await OwnerAsync();
        var pooja = await PoojaAsync(owner);
        using var client = await UserAsync();
        var booking = await BookAsync(client, pooja);
        await PayFirstAsync(client, booking.Id);

        var waiting = await owner.GetFromJsonAsync<PagedResult<AdminPoojaBookingListItem>>("/api/v1/admin/pooja-bookings?view=awaitingDate&pageSize=100", TestClient.Json, _ct);
        Assert.Contains(waiting!.Items, b => b.Id == booking.Id);

        var date = TodayIst.AddDays(5);
        var schedule = await owner.PostAsJsonAsync($"/api/v1/admin/pooja-bookings/{booking.Id}/schedule", new SchedulePoojaRequest(date), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.OK, schedule.StatusCode);

        var day = await owner.GetFromJsonAsync<PagedResult<AdminPoojaBookingListItem>>(
            $"/api/v1/admin/pooja-bookings?view=schedule&from={date:yyyy-MM-dd}&to={date:yyyy-MM-dd}&pageSize=100", TestClient.Json, _ct);
        var row = Assert.Single(day!.Items, b => b.Id == booking.Id);
        Assert.Equal(2, row.ParticipantCount);

        var detail = await owner.GetFromJsonAsync<AdminPoojaBookingDto>($"/api/v1/admin/pooja-bookings/{booking.Id}", TestClient.Json, _ct);
        Assert.Single(detail!.Booking.Payments);
        Assert.False(detail.CanComplete); // the date has not come
    }
}
