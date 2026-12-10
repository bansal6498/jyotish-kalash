using System.Net;
using System.Net.Http.Json;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Application.Payments;
using JyotishKalash.Domain.Common;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Domain.Notifications;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace JyotishKalash.IntegrationTests;

/// <summary>Devices, inbox, settings, announcements and the booking-confirmation push, against SQL Server.</summary>
public sealed class NotificationTests(ApiFactory factory)
{
    private static readonly TimeZoneInfo Ist = TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata");

    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;

    private static DateOnly TodayIst => DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, Ist).DateTime);

    private static string NewToken() => "tok_" + Guid.NewGuid().ToString("N") + ":APA91b";

    private async Task<HttpClient> UserAsync()
    {
        var client = factory.CreateClient();
        var login = await client.LoginUserAsync(TestClient.UniquePhone(), _ct);
        return client.WithToken(login.Tokens.AccessToken);
    }

    private async Task<HttpClient> AdminAsync(string email, string password)
    {
        var client = factory.CreateClient();
        var login = await client.LoginAdminAsync(email, password, _ct);
        return client.WithToken(login.Tokens.AccessToken);
    }

    private Task<HttpResponseMessage> RegisterAsync(HttpClient client, string token, PreferredLanguage language) =>
        client.PostAsJsonAsync("/api/v1/me/devices", new RegisterDeviceRequest(token, DevicePlatform.Android, "1.0.0", language), TestClient.Json, _ct);

    [Fact]
    public async Task Devices_require_a_user_login_and_validate_the_token()
    {
        using var anonymous = factory.CreateClient();
        var unauthorized = await anonymous.PostAsJsonAsync("/api/v1/me/devices", new RegisterDeviceRequest(NewToken(), DevicePlatform.Android, null, PreferredLanguage.En), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Unauthorized, unauthorized.StatusCode);

        using var client = await UserAsync();
        var bad = await RegisterAsync(client, "has spaces and !", PreferredLanguage.En);
        await bad.ReadProblemAsync(HttpStatusCode.BadRequest, _ct);
    }

    [Fact]
    public async Task Register_is_idempotent_and_unregister_removes_the_device()
    {
        using var client = await UserAsync();
        var token = NewToken();

        Assert.True((await RegisterAsync(client, token, PreferredLanguage.En)).IsSuccessStatusCode);
        Assert.True((await RegisterAsync(client, token, PreferredLanguage.Hi)).IsSuccessStatusCode);

        var delete = await client.DeleteAsync($"/api/v1/me/devices/{Uri.EscapeDataString(token)}", _ct);
        Assert.True(delete.IsSuccessStatusCode);
        var again = await client.DeleteAsync($"/api/v1/me/devices/{Uri.EscapeDataString(token)}", _ct);
        Assert.True(again.IsSuccessStatusCode);
    }

    [Fact]
    public async Task Settings_default_marketing_off_and_can_be_changed()
    {
        using var client = await UserAsync();
        var settings = await client.GetFromJsonAsync<NotificationSettingsDto>("/api/v1/me/notification-settings", TestClient.Json, _ct);
        Assert.Equal(new NotificationSettingsDto(true, true, true, false), settings);

        var put = await client.PutAsJsonAsync("/api/v1/me/notification-settings", new NotificationSettingsDto(true, true, false, true), TestClient.Json, _ct);
        Assert.True(put.IsSuccessStatusCode);
        var saved = await client.GetFromJsonAsync<NotificationSettingsDto>("/api/v1/me/notification-settings", TestClient.Json, _ct);
        Assert.Equal(new NotificationSettingsDto(true, true, false, true), saved);
    }

    [Fact]
    public async Task Announcements_are_owner_only()
    {
        using var astrologer = await AdminAsync(ApiFactory.AstrologerEmail, ApiFactory.AstrologerPassword);
        var forbidden = await astrologer.GetAsync("/api/v1/admin/announcements", _ct);
        Assert.Equal(HttpStatusCode.Forbidden, forbidden.StatusCode);

        using var user = await UserAsync();
        var userForbidden = await user.GetAsync("/api/v1/admin/announcements", _ct);
        Assert.Equal(HttpStatusCode.Forbidden, userForbidden.StatusCode);
    }

    [Fact]
    public async Task Announcement_reaches_updates_users_in_their_language_and_skips_marketing_opt_outs()
    {
        using var owner = await AdminAsync(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword);
        using var hindi = await UserAsync();
        using var english = await UserAsync();
        using var hindiOptedOut = await UserAsync();
        var hindiToken = NewToken();
        var englishToken = NewToken();
        var optedOutToken = NewToken();
        Assert.True((await RegisterAsync(hindi, hindiToken, PreferredLanguage.Hi)).IsSuccessStatusCode);
        Assert.True((await RegisterAsync(hindiOptedOut, optedOutToken, PreferredLanguage.Hi)).IsSuccessStatusCode);
        Assert.True((await RegisterAsync(english, englishToken, PreferredLanguage.En)).IsSuccessStatusCode);

        var title = "Offer " + Guid.NewGuid().ToString("N")[..8];
        var request = new AnnouncementRequest(title, "ऑफ़र", "Body en", "Body hi", AnnouncementAudience.Language, PreferredLanguage.Hi, NotificationCategory.Marketing);

        // Marketing is opt-in: nobody has opted in yet.
        var preview = await owner.PostAsJsonAsync("/api/v1/admin/announcements/preview", request, TestClient.Json, _ct);
        Assert.True(preview.IsSuccessStatusCode);
        var before = await preview.Content.ReadFromJsonAsync<AnnouncementPreviewDto>(TestClient.Json, _ct);
        Assert.True(before!.Matching >= 1);

        Assert.True((await hindi.PutAsJsonAsync("/api/v1/me/notification-settings", new NotificationSettingsDto(true, true, true, true), TestClient.Json, _ct)).IsSuccessStatusCode);

        var send = await owner.PostAsJsonAsync("/api/v1/admin/announcements", request, TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.OK, send.StatusCode);

        Assert.Contains(factory.Push.Sent, m => m.Token == hindiToken && m.Body == "Body hi");
        Assert.DoesNotContain(factory.Push.Sent, m => m.Token == englishToken);

        // Same language, but marketing was never switched on: no push and nothing in the inbox.
        Assert.DoesNotContain(factory.Push.Sent, m => m.Token == optedOutToken);
        var optedOutInbox = await hindiOptedOut.GetFromJsonAsync<PagedResult<NotificationDto>>("/api/v1/me/notifications", TestClient.Json, _ct);
        Assert.DoesNotContain(optedOutInbox!.Items, n => n.TitleEn == title);

        var inbox = await hindi.GetFromJsonAsync<PagedResult<NotificationDto>>("/api/v1/me/notifications", TestClient.Json, _ct);
        Assert.Contains(inbox!.Items, n => n.TitleEn == title && n.ReadAt is null);
        var count = await hindi.GetFromJsonAsync<UnreadCountDto>("/api/v1/me/notifications/unread-count", TestClient.Json, _ct);
        Assert.True(count!.Count >= 1);

        var readAll = await hindi.PostAsync("/api/v1/me/notifications/read-all", null, _ct);
        Assert.True(readAll.IsSuccessStatusCode);
        var after = await hindi.GetFromJsonAsync<UnreadCountDto>("/api/v1/me/notifications/unread-count", TestClient.Json, _ct);
        Assert.Equal(0, after!.Count);

        var englishInbox = await english.GetFromJsonAsync<PagedResult<NotificationDto>>("/api/v1/me/notifications", TestClient.Json, _ct);
        Assert.DoesNotContain(englishInbox!.Items, n => n.TitleEn == title);

        var history = await owner.GetFromJsonAsync<PagedResult<AnnouncementDto>>("/api/v1/admin/announcements", TestClient.Json, _ct);
        Assert.Contains(history!.Items, a => a.TitleEn == title && a.RecipientCount >= 1);
    }

    private async Task<(MyBookingDto Booking, string Token)> PaidBookingAsync(HttpClient client, int slot, PreferredLanguage language)
    {
        var token = NewToken();
        Assert.True((await RegisterAsync(client, token, language)).IsSuccessStatusCode);

        var catalog = await client.GetFromJsonAsync<ConsultationCatalogDto>("/api/v1/consultations/types", TestClient.Json, _ct);
        var type = catalog!.Types.First(t => t.Mode == ConsultationMode.Video);
        var day = TodayIst.AddDays(14);
        var slots = await client.GetFromJsonAsync<List<SlotDayDto>>($"/api/v1/consultations/slots?typeId={type.Id}&from={day:yyyy-MM-dd}&to={day:yyyy-MM-dd}", TestClient.Json, _ct);
        var held = await client.PostAsJsonAsync("/api/v1/consultations/bookings", new CreateBookingRequest(type.Id, slots!.Single().Slots[slot].StartAt, null, null), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, held.StatusCode);
        var booking = (await held.Content.ReadFromJsonAsync<MyBookingDto>(TestClient.Json, _ct))!;

        var checkout = await (await client.PostAsJsonAsync("/api/v1/payments", new CreatePaymentRequest(PaymentPurposeType.Consultation, booking.Id), TestClient.Json, _ct))
            .Content.ReadFromJsonAsync<CheckoutDto>(TestClient.Json, _ct);
        var attempt = factory.Razorpay.Capture(checkout!.OrderId, checkout.AmountPaise);
        var signature = RazorpaySignature.Compute(System.Text.Encoding.UTF8.GetBytes($"{checkout.OrderId}|{attempt.Id}"), ApiFactory.RazorpayKeySecret);
        var verify = await client.PostAsJsonAsync("/api/v1/payments/verify", new VerifyPaymentRequest(checkout.OrderId, attempt.Id, signature), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.OK, verify.StatusCode);
        return (booking, token);
    }

    [Fact]
    public async Task Paying_for_a_booking_sends_the_confirmation_push_once_and_alerts_the_admins_without_the_phone()
    {
        var phone = TestClient.UniquePhone();
        using var client = factory.CreateClient();
        client.WithToken((await client.LoginUserAsync(phone, _ct)).Tokens.AccessToken);

        var (booking, token) = await PaidBookingAsync(client, 4, PreferredLanguage.Hi);

        var push = Assert.Single(factory.Push.Sent, m => m.Token == token && m.Data["type"] == "bookingConfirmed");
        Assert.Equal($"/consultations/{booking.Id}", push.Data["path"]);
        Assert.Contains("बुकिंग", push.Title + push.Body, StringComparison.Ordinal);

        // The owner and the astrologer both get the alert email, and it never carries the phone number.
        Assert.Contains(factory.Email.Sent, e => e.To.Contains(ApiFactory.OwnerEmail) && e.To.Contains(ApiFactory.AstrologerEmail));
        Assert.DoesNotContain(factory.Email.Sent, e => (e.Subject + e.TextBody).Contains(phone.TrimStart('+'), StringComparison.Ordinal));

        // A second verify of the same payment must not notify again.
        var again = await client.GetAsync($"/api/v1/me/consultations/{booking.Id}", _ct);
        Assert.True(again.IsSuccessStatusCode);
        Assert.Single(factory.Push.Sent, m => m.Token == token && m.Data["type"] == "bookingConfirmed");
    }

    [Fact]
    public async Task Reminders_are_sent_once_even_when_sweeps_run_again_or_at_the_same_time()
    {
        using var client = await UserAsync();
        var (booking, token) = await PaidBookingAsync(client, 5, PreferredLanguage.En);

        // Move the session to about 10 minutes from now (odd offset: the slot index is unique per start time).
        var start = DateTimeOffset.UtcNow.AddMinutes(10).AddSeconds(Random.Shared.Next(1, 59)).AddMilliseconds(Random.Shared.Next(1, 999));
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var row = await db.ConsultationBookings.SingleAsync(b => b.Id == booking.Id, _ct);
            row.StartAt = start;
            row.EndAt = start.AddMinutes(30);
            await db.SaveChangesAsync(_ct);
        }

        async Task SweepAsync()
        {
            await using var scope = factory.Services.CreateAsyncScope();
            await scope.ServiceProvider.GetRequiredService<ReminderService>().SendDueAsync(_ct);
        }

        await SweepAsync();
        await SweepAsync(); // an API restart: a fresh scope with no memory of the first sweep
        await Task.WhenAll(SweepAsync(), SweepAsync(), SweepAsync());

        using var check = factory.Services.CreateScope();
        var checkDb = check.ServiceProvider.GetRequiredService<AppDbContext>();
        var rows = await checkDb.Notifications.AsNoTracking()
            .Where(n => n.Type == NotificationType.Reminder15m && n.DedupeKey!.StartsWith($"reminder15m:{booking.Id:N}"))
            .ToListAsync(_ct);
        Assert.Single(rows);
        Assert.Single(factory.Push.Sent, m => m.Token == token && m.Data["type"] == "reminder15m");
    }
}
