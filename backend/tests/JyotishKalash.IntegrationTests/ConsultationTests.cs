using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace JyotishKalash.IntegrationTests;

/// <summary>
/// Consultations end to end against SQL Server. Each test books on its own day (today + N, IST) so tests don't take
/// each other's slots. Tests that change the weekly hours restore the seeded ones.
/// </summary>
public sealed class ConsultationTests(ApiFactory factory)
{
    private static readonly TimeZoneInfo Ist = TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata");
    private const string Meet = "https://meet.google.com/abc-defg-hij";

    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;

    private static DateOnly TodayIst => DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, Ist).DateTime);

    private async Task<HttpClient> UserAsync()
    {
        var client = factory.CreateClient();
        var login = await client.LoginUserAsync(TestClient.UniquePhone(), _ct);
        return client.WithToken(login.Tokens.AccessToken);
    }

    private async Task<HttpClient> AdminAsync()
    {
        var client = factory.CreateClient();
        var login = await client.LoginAdminAsync(ApiFactory.AstrologerEmail, ApiFactory.AstrologerPassword, _ct);
        return client.WithToken(login.Tokens.AccessToken);
    }

    private async Task<ConsultationTypeDto> TypeAsync(HttpClient client, ConsultationMode mode = ConsultationMode.Video)
    {
        var catalog = await client.GetFromJsonAsync<ConsultationCatalogDto>("/api/v1/consultations/types", TestClient.Json, _ct);
        return catalog!.Types.First(t => t.Mode == mode);
    }

    private async Task<List<SlotDto>> SlotsAsync(HttpClient client, Guid typeId, DateOnly day)
    {
        var days = await client.GetFromJsonAsync<List<SlotDayDto>>($"/api/v1/consultations/slots?typeId={typeId}&from={day:yyyy-MM-dd}&to={day:yyyy-MM-dd}", TestClient.Json, _ct);
        return [.. days!.Single().Slots];
    }

    private static Task<HttpResponseMessage> BookAsync(HttpClient client, Guid typeId, DateTimeOffset start, CancellationToken ct) =>
        client.PostAsJsonAsync("/api/v1/consultations/bookings", new CreateBookingRequest(typeId, start, null, "Marriage timing?"), TestClient.Json, ct);

    private async Task ConfirmAsync(Guid bookingId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var booking = await db.ConsultationBookings.SingleAsync(b => b.Id == bookingId, _ct);
        booking.Status = BookingStatus.Confirmed;
        booking.HoldExpiresAt = null;
        await db.SaveChangesAsync(_ct);
    }

    [Fact]
    public async Task Seeded_catalog_has_30_minute_audio_and_video_at_2100()
    {
        using var client = factory.CreateClient();

        var catalog = await client.GetFromJsonAsync<ConsultationCatalogDto>("/api/v1/consultations/types", TestClient.Json, _ct);

        Assert.NotNull(catalog!.Astrologer);
        Assert.Contains(catalog.Types, t => t is { Mode: ConsultationMode.Audio, DurationMinutes: 30, PricePaise: 2100_00 });
        Assert.Contains(catalog.Types, t => t is { Mode: ConsultationMode.Video, DurationMinutes: 30, PricePaise: 2100_00 });
        Assert.Equal(new BookingRulesDto(2, 14, 10, 24, 12, 1), catalog.Rules);
    }

    [Fact]
    public async Task Slots_are_public_and_in_ist()
    {
        using var client = factory.CreateClient();
        var type = await TypeAsync(client);

        var slots = await SlotsAsync(client, type.Id, TodayIst.AddDays(13));

        Assert.Equal(13, slots.Count);
        Assert.Equal(TimeSpan.FromMinutes(330), slots[0].StartAt.Offset);
        Assert.Equal(new TimeSpan(10, 0, 0), slots[0].StartAt.TimeOfDay);
        Assert.Equal(new TimeSpan(18, 0, 0), slots[^1].StartAt.TimeOfDay);
    }

    [Fact]
    public async Task Same_slot_at_once_only_one_user_gets_it()
    {
        var clients = await Task.WhenAll(Enumerable.Range(0, 8).Select(_ => UserAsync()));
        try
        {
            var type = await TypeAsync(clients[0]);
            var slot = (await SlotsAsync(clients[0], type.Id, TodayIst.AddDays(3)))[4];

            var responses = await Task.WhenAll(clients.Select(c => BookAsync(c, type.Id, slot.StartAt, _ct)));

            Assert.Equal(1, responses.Count(r => r.StatusCode == HttpStatusCode.Created));
            foreach (var conflict in responses.Where(r => r.StatusCode != HttpStatusCode.Created))
            {
                var problem = await conflict.ReadProblemAsync(HttpStatusCode.Conflict, _ct);
                Assert.Equal("consultation.slot_unavailable", problem.GetProperty("code").GetString());
            }

            Assert.DoesNotContain(await SlotsAsync(clients[0], type.Id, TodayIst.AddDays(3)), s => s.StartAt == slot.StartAt);
            foreach (var r in responses)
            {
                r.Dispose();
            }
        }
        finally
        {
            foreach (var c in clients)
            {
                c.Dispose();
            }
        }
    }

    [Fact]
    public async Task Different_types_cannot_overlap_on_the_same_time()
    {
        using var alice = await UserAsync();
        using var bob = await UserAsync();
        var video = await TypeAsync(alice);
        var audio = await TypeAsync(alice, ConsultationMode.Audio);
        var slot = (await SlotsAsync(alice, video.Id, TodayIst.AddDays(4)))[2];

        var responses = await Task.WhenAll(BookAsync(alice, video.Id, slot.StartAt, _ct), BookAsync(bob, audio.Id, slot.StartAt, _ct));

        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Created);
        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task Booking_holds_pending_payment_and_shows_in_my_upcoming()
    {
        using var client = await UserAsync();
        var type = await TypeAsync(client);
        var slot = (await SlotsAsync(client, type.Id, TodayIst.AddDays(5)))[0];

        using var response = await BookAsync(client, type.Id, slot.StartAt, _ct);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var booking = await response.Content.ReadFromJsonAsync<MyBookingDto>(TestClient.Json, _ct);
        Assert.Equal(BookingStatus.PendingPayment, booking!.Status);
        Assert.Equal(2100_00, booking.PricePaise);
        Assert.Equal(slot.StartAt, booking.StartAt);
        Assert.InRange(booking.HoldExpiresAt!.Value - DateTimeOffset.UtcNow, TimeSpan.FromMinutes(9), TimeSpan.FromMinutes(10.1));
        Assert.Equal($"/api/v1/me/consultations/{booking.Id}", response.Headers.Location?.AbsolutePath);

        var upcoming = await client.GetFromJsonAsync<PagedResult<MyBookingDto>>("/api/v1/me/consultations?scope=upcoming", TestClient.Json, _ct);
        Assert.Equal(booking.Id, Assert.Single(upcoming!.Items).Id);
    }

    [Fact]
    public async Task Lapsed_hold_frees_the_slot()
    {
        using var alice = await UserAsync();
        using var bob = await UserAsync();
        var type = await TypeAsync(alice);
        var slot = (await SlotsAsync(alice, type.Id, TodayIst.AddDays(6)))[1];
        using var first = await BookAsync(alice, type.Id, slot.StartAt, _ct);
        var held = await first.Content.ReadFromJsonAsync<MyBookingDto>(TestClient.Json, _ct);

        // Pretend the 10 minutes passed.
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var booking = await db.ConsultationBookings.SingleAsync(b => b.Id == held!.Id, _ct);
            booking.HoldExpiresAt = DateTimeOffset.UtcNow.AddSeconds(-1);
            await db.SaveChangesAsync(_ct);
        }

        Assert.Contains(await SlotsAsync(bob, type.Id, TodayIst.AddDays(6)), s => s.StartAt == slot.StartAt);
        using var second = await BookAsync(bob, type.Id, slot.StartAt, _ct);
        Assert.Equal(HttpStatusCode.Created, second.StatusCode);
        var mine = await alice.GetFromJsonAsync<MyBookingDto>($"/api/v1/me/consultations/{held!.Id}", TestClient.Json, _ct);
        Assert.Equal(BookingStatus.Expired, mine!.Status);
    }

    [Fact]
    public async Task Meet_link_from_admin_reaches_the_app()
    {
        using var user = await UserAsync();
        using var admin = await AdminAsync();
        var type = await TypeAsync(user);
        var slot = (await SlotsAsync(user, type.Id, TodayIst.AddDays(7)))[0];
        using var created = await BookAsync(user, type.Id, slot.StartAt, _ct);
        var booking = await created.Content.ReadFromJsonAsync<MyBookingDto>(TestClient.Json, _ct);
        await ConfirmAsync(booking!.Id);

        using var bad = await admin.PutAsJsonAsync($"/api/v1/admin/consultations/bookings/{booking.Id}/meet-link", new SetMeetLinkRequest("https://zoom.us/j/1"), TestClient.Json, _ct);
        await bad.ReadProblemAsync(HttpStatusCode.BadRequest, _ct);
        using var put = await admin.PutAsJsonAsync($"/api/v1/admin/consultations/bookings/{booking.Id}/meet-link", new SetMeetLinkRequest(Meet), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.OK, put.StatusCode);

        var mine = await user.GetFromJsonAsync<MyBookingDto>($"/api/v1/me/consultations/{booking.Id}", TestClient.Json, _ct);
        Assert.Equal(Meet, mine!.MeetLink);
        Assert.Equal(slot.StartAt.AddMinutes(-15), mine.JoinOpensAt);

        var detail = await admin.GetFromJsonAsync<AdminBookingDetail>($"/api/v1/admin/consultations/bookings/{booking.Id}", TestClient.Json, _ct);
        Assert.Equal("Marriage timing?", detail!.Question);
        Assert.True(detail.Booking.HasMeetLink);
    }

    [Fact]
    public async Task Cancel_and_reschedule_rules_are_enforced_with_clear_errors()
    {
        using var user = await UserAsync();
        var type = await TypeAsync(user);
        var far = await SlotsAsync(user, type.Id, TodayIst.AddDays(8));
        using var created = await BookAsync(user, type.Id, far[0].StartAt, _ct);
        var booking = await created.Content.ReadFromJsonAsync<MyBookingDto>(TestClient.Json, _ct);

        // Pending: reschedule refused.
        using var pendingMove = await user.PostAsJsonAsync($"/api/v1/me/consultations/{booking!.Id}/reschedule", new RescheduleBookingRequest(far[1].StartAt), TestClient.Json, _ct);
        Assert.Equal("consultation.not_reschedulable", (await pendingMove.ReadProblemAsync(HttpStatusCode.Conflict, _ct)).GetProperty("code").GetString());

        await ConfirmAsync(booking.Id);
        using var moved = await user.PostAsJsonAsync($"/api/v1/me/consultations/{booking.Id}/reschedule", new RescheduleBookingRequest(far[3].StartAt), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.OK, moved.StatusCode);
        Assert.Equal(far[3].StartAt, (await moved.Content.ReadFromJsonAsync<MyBookingDto>(TestClient.Json, _ct))!.StartAt);

        using var twice = await user.PostAsJsonAsync($"/api/v1/me/consultations/{booking.Id}/reschedule", new RescheduleBookingRequest(far[5].StartAt), TestClient.Json, _ct);
        var limit = await twice.ReadProblemAsync(HttpStatusCode.Conflict, _ct);
        Assert.Equal("consultation.reschedule_limit", limit.GetProperty("code").GetString());

        // Move the booking to start in 20 hours: inside the 24-hour cancel cut-off.
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var stored = await db.ConsultationBookings.SingleAsync(b => b.Id == booking.Id, _ct);
            stored.StartAt = DateTimeOffset.UtcNow.AddHours(20);
            stored.EndAt = stored.StartAt.AddMinutes(30);
            await db.SaveChangesAsync(_ct);
        }

        using var late = await user.PostAsJsonAsync($"/api/v1/me/consultations/{booking.Id}/cancel", new CancelBookingRequest(null), TestClient.Json, _ct);
        var problem = await late.ReadProblemAsync(HttpStatusCode.Conflict, _ct);
        Assert.Equal("consultation.cancel_window_closed", problem.GetProperty("code").GetString());
        Assert.Contains("24 hours", problem.GetProperty("title").GetString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Someone_elses_booking_is_not_found()
    {
        using var alice = await UserAsync();
        using var bob = await UserAsync();
        var type = await TypeAsync(alice);
        var slot = (await SlotsAsync(alice, type.Id, TodayIst.AddDays(9)))[0];
        using var created = await BookAsync(alice, type.Id, slot.StartAt, _ct);
        var booking = await created.Content.ReadFromJsonAsync<MyBookingDto>(TestClient.Json, _ct);

        using var get = await bob.GetAsync($"/api/v1/me/consultations/{booking!.Id}", _ct);
        using var cancel = await bob.PostAsJsonAsync($"/api/v1/me/consultations/{booking.Id}/cancel", new CancelBookingRequest(null), TestClient.Json, _ct);

        Assert.Equal(HttpStatusCode.NotFound, get.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, cancel.StatusCode);
    }

    [Fact]
    public async Task Availability_change_in_admin_changes_slots_immediately()
    {
        using var admin = await AdminAsync();
        using var app = factory.CreateClient();
        var type = await TypeAsync(app);
        var day = TodayIst.AddDays(10);
        var original = await admin.GetFromJsonAsync<List<AvailabilityWindowDto>>("/api/v1/admin/consultations/availability", TestClient.Json, _ct);
        try
        {
            var changed = original!.Where(w => w.DayOfWeek != day.DayOfWeek)
                .Append(new AvailabilityWindowDto(day.DayOfWeek, new TimeOnly(16, 0), new TimeOnly(17, 0), true)).ToList();
            using var put = await admin.PutAsJsonAsync("/api/v1/admin/consultations/availability", new SaveAvailabilityRequest(changed), TestClient.Json, _ct);
            Assert.Equal(HttpStatusCode.OK, put.StatusCode);

            var slots = await SlotsAsync(app, type.Id, day);
            Assert.Equal([new TimeSpan(16, 0, 0)], slots.Select(s => s.StartAt.TimeOfDay));
        }
        finally
        {
            using var restore = await admin.PutAsJsonAsync("/api/v1/admin/consultations/availability", new SaveAvailabilityRequest(original!), TestClient.Json, _ct);
            restore.EnsureSuccessStatusCode();
        }

        Assert.Equal(13, (await SlotsAsync(app, type.Id, day)).Count);
    }

    [Fact]
    public async Task Admin_manages_types_blocks_settings_and_is_audited()
    {
        using var admin = await AdminAsync();
        using var app = factory.CreateClient();

        using var created = await admin.PostAsJsonAsync("/api/v1/admin/consultations/types",
            new SaveConsultationTypeRequest("Quick question", "त्वरित प्रश्न", 15, ConsultationMode.Audio, 501_00, false, 50), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var type = await created.Content.ReadFromJsonAsync<AdminConsultationTypeDto>(TestClient.Json, _ct);
        Assert.DoesNotContain((await app.GetFromJsonAsync<ConsultationCatalogDto>("/api/v1/consultations/types", TestClient.Json, _ct))!.Types, t => t.Id == type!.Id);
        using var deleted = await admin.DeleteAsync($"/api/v1/admin/consultations/types/{type!.Id}", _ct);
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);

        var day = TodayIst.AddDays(11);
        var start = new DateTimeOffset(day.ToDateTime(TimeOnly.MinValue), TimeSpan.FromMinutes(330));
        using var block = await admin.PostAsJsonAsync("/api/v1/admin/consultations/blocked", new CreateBlockedPeriodRequest(start, start.AddDays(1), "Diwali"), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, block.StatusCode);
        var period = await block.Content.ReadFromJsonAsync<BlockedPeriodCreatedDto>(TestClient.Json, _ct);
        var video = await TypeAsync(app);
        Assert.Empty(await SlotsAsync(app, video.Id, day));
        using var unblock = await admin.DeleteAsync($"/api/v1/admin/consultations/blocked/{period!.Period.Id}", _ct);
        Assert.Equal(13, (await SlotsAsync(app, video.Id, day)).Count);

        var settings = await admin.GetFromJsonAsync<BookingSettingsDto>("/api/v1/admin/consultations/settings", TestClient.Json, _ct);
        using var invalid = await admin.PutAsJsonAsync("/api/v1/admin/consultations/settings", settings! with { HoldMinutes = 1 }, TestClient.Json, _ct);
        await invalid.ReadProblemAsync(HttpStatusCode.BadRequest, _ct);
        using var same = await admin.PutAsJsonAsync("/api/v1/admin/consultations/settings", settings, TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.OK, same.StatusCode);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        string[] actions = ["consultation_type.create", "consultation_type.delete", "blocked_period.create", "blocked_period.delete", "booking_settings.update"];
        Assert.All(actions, a => Assert.True(db.AuditLogs.Any(l => l.Action == a)));
    }

    [Fact]
    public async Task Admin_bookings_list_calendar_and_cancel()
    {
        using var user = await UserAsync();
        using var admin = await AdminAsync();
        var type = await TypeAsync(user);
        var day = TodayIst.AddDays(12);
        var slot = (await SlotsAsync(user, type.Id, day))[6];
        using var created = await BookAsync(user, type.Id, slot.StartAt, _ct);
        var booking = await created.Content.ReadFromJsonAsync<MyBookingDto>(TestClient.Json, _ct);

        var list = await admin.GetFromJsonAsync<PagedResult<AdminBookingListItem>>($"/api/v1/admin/consultations/bookings?search={booking!.BookingNumber}", TestClient.Json, _ct);
        Assert.Equal(booking.Id, Assert.Single(list!.Items).Id);
        var calendar = await admin.GetFromJsonAsync<List<AdminBookingListItem>>($"/api/v1/admin/consultations/calendar?from={day:yyyy-MM-dd}&to={day:yyyy-MM-dd}", TestClient.Json, _ct);
        Assert.Contains(calendar!, b => b.Id == booking.Id);

        using var cancel = await admin.PostAsJsonAsync($"/api/v1/admin/consultations/bookings/{booking.Id}/cancel", new AdminCancelBookingRequest("Astrologer travelling"), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.OK, cancel.StatusCode);
        var mine = await user.GetFromJsonAsync<MyBookingDto>($"/api/v1/me/consultations/{booking.Id}", TestClient.Json, _ct);
        Assert.Equal(BookingStatus.Cancelled, mine!.Status);
        Assert.Equal("Astrologer travelling", mine.CancelReason);
        Assert.Contains(await SlotsAsync(user, type.Id, day), s => s.StartAt == slot.StartAt);
    }

    [Fact]
    public async Task Users_cannot_reach_admin_endpoints_and_guests_cannot_book()
    {
        using var user = await UserAsync();
        using var guest = factory.CreateClient();

        using var adminCall = await user.GetAsync("/api/v1/admin/consultations/bookings", _ct);
        using var guestBook = await guest.PostAsJsonAsync("/api/v1/consultations/bookings", new CreateBookingRequest(Guid.NewGuid(), DateTimeOffset.UtcNow, null, null), TestClient.Json, _ct);

        Assert.Equal(HttpStatusCode.Forbidden, adminCall.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, guestBook.StatusCode);
    }

    [Fact]
    public async Task Enums_are_camel_case_strings()
    {
        using var client = factory.CreateClient();

        var json = await client.GetFromJsonAsync<JsonElement>("/api/v1/consultations/types", _ct);

        Assert.Contains(json.GetProperty("types").EnumerateArray(), t => t.GetProperty("mode").GetString() == "video");
    }
}
