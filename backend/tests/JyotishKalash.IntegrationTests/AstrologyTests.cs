using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Users;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Domain.Common;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.Extensions.DependencyInjection;

namespace JyotishKalash.IntegrationTests;

public sealed class AstrologyTests(ApiFactory factory)
{
    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;

    private static BirthProfileRequest Profile(string name, TimeOnly? time = null) =>
        new("Self", name, Gender.Male, new DateOnly(1990, 1, 1), time ?? new TimeOnly(6, 0), false,
            "Kanpur, Kanpur Nagar, Uttar Pradesh", 26.46523, 80.34975, "Asia/Kolkata", true);

    private static BirthDetailsRequest Details(string name, Gender gender) =>
        new(name, gender, new DateOnly(1992, 5, 10), new TimeOnly(10, 30), false, "Lucknow", 26.83928, 80.92313, "Asia/Kolkata");

    private async Task<(HttpClient Client, Guid UserId)> SignedInAsync()
    {
        var client = factory.CreateClient();
        var login = await client.LoginUserAsync(TestClient.UniquePhone(), _ct);
        client.WithToken(login.Tokens.AccessToken);
        var me = await client.GetFromJsonAsync<MeDto>("/api/v1/me", TestClient.Json, _ct);
        return (client, me!.Id);
    }

    private async Task<BirthProfileDto> AddProfileAsync(HttpClient client, BirthProfileRequest request)
    {
        using var response = await client.PostAsJsonAsync("/api/v1/me/birth-profiles", request, TestClient.Json, _ct);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<BirthProfileDto>(TestClient.Json, _ct))!;
    }

    [Fact]
    public async Task Kundli_is_calculated_once_then_cached()
    {
        var (client, _) = await SignedInAsync();
        using var _c = client;
        var name = "Kundli " + Guid.NewGuid().ToString("N")[..8];
        var profile = await AddProfileAsync(client, Profile(name));

        var first = await client.GetFromJsonAsync<KundliResponse>($"/api/v1/me/birth-profiles/{profile.Id}/kundli", TestClient.Json, _ct);
        var second = await client.GetFromJsonAsync<KundliResponse>($"/api/v1/me/birth-profiles/{profile.Id}/kundli", TestClient.Json, _ct);

        Assert.Equal(1, factory.Astrology.Calls[name]);
        Assert.Equal(ZodiacSign.Aries, second!.Chart.Lagna.Sign);
        Assert.Equal(9, second.Chart.Planets.Count);
        Assert.Equal("LAHIRI", second.Settings.Ayanamsa);
        Assert.False(second.IsStale);
        Assert.Equal(first!.CalculatedAt, second.CalculatedAt);
    }

    [Fact]
    public async Task Kundli_uses_cached_chart_when_provider_is_down()
    {
        var (client, _) = await SignedInAsync();
        using var _c = client;
        var profile = await AddProfileAsync(client, Profile("Cached person"));
        (await client.GetAsync($"/api/v1/me/birth-profiles/{profile.Id}/kundli", _ct)).EnsureSuccessStatusCode();

        // Birth time changes, and the provider is down for this person: the old chart is served, marked stale.
        using var put = await client.PutAsJsonAsync($"/api/v1/me/birth-profiles/{profile.Id}",
            Profile(FakeAstrologyProvider.DownName, new TimeOnly(7, 0)), TestClient.Json, _ct);
        put.EnsureSuccessStatusCode();
        var kundli = await client.GetFromJsonAsync<KundliResponse>($"/api/v1/me/birth-profiles/{profile.Id}/kundli", TestClient.Json, _ct);

        Assert.True(kundli!.IsStale);
    }

    [Fact]
    public async Task Kundli_is_503_when_provider_down_and_nothing_cached()
    {
        var (client, _) = await SignedInAsync();
        using var _c = client;
        var profile = await AddProfileAsync(client, Profile(FakeAstrologyProvider.DownName));

        using var response = await client.GetAsync($"/api/v1/me/birth-profiles/{profile.Id}/kundli", _ct);

        var problem = await response.ReadProblemAsync(HttpStatusCode.ServiceUnavailable, _ct);
        Assert.Equal("astrology.unavailable", problem.GetProperty("code").GetString());
    }

    [Fact]
    public async Task Kundli_of_someone_elses_profile_is_404()
    {
        var (owner, _) = await SignedInAsync();
        using var _o = owner;
        var profile = await AddProfileAsync(owner, Profile("Private"));
        var (other, _) = await SignedInAsync();
        using var _x = other;

        using var response = await other.GetAsync($"/api/v1/me/birth-profiles/{profile.Id}/kundli", _ct);
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Kundli_preview_is_not_stored()
    {
        var (client, _) = await SignedInAsync();
        using var _c = client;

        using var response = await client.PostAsJsonAsync("/api/v1/kundli/preview", Details("Guest", Gender.Female), TestClient.Json, _ct);

        response.EnsureSuccessStatusCode();
        var kundli = await response.Content.ReadFromJsonAsync<KundliResponse>(TestClient.Json, _ct);
        Assert.Null(kundli!.BirthProfileId);
        Assert.Equal("Guest", kundli.Name);
    }

    [Fact]
    public async Task Guests_get_kundli_match_and_panchang_without_login()
    {
        using var guest = factory.CreateClient();

        using var kundli = await guest.PostAsJsonAsync("/api/v1/kundli/preview", Details("Guest", Gender.Female), TestClient.Json, _ct);
        kundli.EnsureSuccessStatusCode();

        using var match = await guest.PostAsJsonAsync("/api/v1/matching/preview",
            new MatchRequest(new MatchPartyRequest(null, Details("Boy", Gender.Male)), new MatchPartyRequest(null, Details("Girl", Gender.Female))), TestClient.Json, _ct);
        match.EnsureSuccessStatusCode();
        var report = await match.Content.ReadFromJsonAsync<MatchReportDto>(TestClient.Json, _ct);
        Assert.Equal(Guid.Empty, report!.Id);
        Assert.Equal(36, report.Result.Max);

        using var panchang = await guest.GetAsync(new Uri("/api/v1/panchang?date=2026-12-02&lat=25.3176&long=82.9739&tz=Asia/Kolkata", UriKind.Relative), _ct);
        panchang.EnsureSuccessStatusCode();

        // Saved-profile ids need an account.
        using var withProfile = await guest.PostAsJsonAsync("/api/v1/matching/preview",
            new MatchRequest(new MatchPartyRequest(Guid.NewGuid(), null), new MatchPartyRequest(null, Details("Girl", Gender.Female))), TestClient.Json, _ct);
        await withProfile.ReadProblemAsync(HttpStatusCode.NotFound, _ct);
    }

    [Fact]
    public async Task Matching_preview_is_not_saved()
    {
        var (client, _) = await SignedInAsync();
        using var _c = client;

        using var match = await client.PostAsJsonAsync("/api/v1/matching/preview",
            new MatchRequest(new MatchPartyRequest(null, Details("Boy", Gender.Male)), new MatchPartyRequest(null, Details("Girl", Gender.Female))), TestClient.Json, _ct);
        match.EnsureSuccessStatusCode();

        var list = await client.GetFromJsonAsync<PagedResult<MatchListItem>>("/api/v1/me/matching?page=1&pageSize=10", TestClient.Json, _ct);
        Assert.Empty(list!.Items);
    }

    [Fact]
    public async Task Kundli_json_uses_camel_case_enums()
    {
        var (client, _) = await SignedInAsync();
        using var _c = client;
        using var response = await client.PostAsJsonAsync("/api/v1/kundli/preview", Details("Guest", Gender.Female), TestClient.Json, _ct);
        var json = await response.Content.ReadFromJsonAsync<JsonElement>(_ct);

        Assert.Equal("aries", json.GetProperty("chart").GetProperty("lagna").GetProperty("sign").GetString());
        Assert.Equal("rohini", json.GetProperty("chart").GetProperty("moonNakshatra").GetString());
        Assert.Equal("d1", json.GetProperty("chart").GetProperty("vargas")[0].GetProperty("varga").GetString());
    }

    [Fact]
    public async Task Matching_saves_history()
    {
        var (client, _) = await SignedInAsync();
        using var _c = client;
        var boy = await AddProfileAsync(client, Profile("Boy profile"));

        using var created = await client.PostAsJsonAsync("/api/v1/matching",
            new MatchRequest(new MatchPartyRequest(boy.Id, null), new MatchPartyRequest(null, Details("Girl", Gender.Female))), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var json = await created.Content.ReadAsStringAsync(_ct);
        Assert.Contains("\"cancellations\":[{\"dosha\":\"bhakoot\",\"rule\":\"bhakootSameLord\"}]", json, StringComparison.Ordinal);
        Assert.Contains("\"bhakootDoshaActive\":false", json, StringComparison.Ordinal);
        var match = JsonSerializer.Deserialize<MatchReportDto>(json, TestClient.Json);

        Assert.Equal(8, match!.Result.Kootas.Count);
        Assert.Equal([1, 2, 3, 4, 5, 6, 7, 8], match.Result.Kootas.Select(k => k.Max));
        Assert.Equal(36, match.Result.Max);
        Assert.Equal("Boy profile", match.Boy.Name);

        var list = await client.GetFromJsonAsync<PagedResult<MatchListItem>>("/api/v1/me/matching?page=1&pageSize=10", TestClient.Json, _ct);
        var item = Assert.Single(list!.Items);
        Assert.Equal(match.Result.Total, item.Total);

        var again = await client.GetFromJsonAsync<MatchReportDto>($"/api/v1/me/matching/{match.Id}", TestClient.Json, _ct);
        Assert.Equal(match.Result.Total, again!.Result.Total);
        Assert.Equal(match.Result.Cancellations, again.Result.Cancellations);
        Assert.True(again.Result.BhakootDosha);
        Assert.Equal(0, again.Result.Kootas[(int)Koota.Bhakoot].Obtained);

        using var deleted = await client.DeleteAsync($"/api/v1/me/matching/{match.Id}", _ct);
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
    }

    [Fact]
    public async Task Matching_edit_recalculates_in_place()
    {
        var (client, _) = await SignedInAsync();
        using var _c = client;
        var girl = new MatchPartyRequest(null, Details("Girl", Gender.Female));
        using var created = await client.PostAsJsonAsync("/api/v1/matching",
            new MatchRequest(new MatchPartyRequest(null, Details("Boy", Gender.Male)), girl), TestClient.Json, _ct);
        var match = await created.Content.ReadFromJsonAsync<MatchReportDto>(TestClient.Json, _ct);

        using var updated = await client.PutAsJsonAsync($"/api/v1/me/matching/{match!.Id}",
            new MatchRequest(new MatchPartyRequest(null, Details("Boy renamed", Gender.Male)), girl), TestClient.Json, _ct);

        updated.EnsureSuccessStatusCode();
        var edited = await updated.Content.ReadFromJsonAsync<MatchReportDto>(TestClient.Json, _ct);
        Assert.Equal(match.Id, edited!.Id);
        Assert.Equal("Boy renamed", edited.Boy.Name);
        var list = await client.GetFromJsonAsync<PagedResult<MatchListItem>>("/api/v1/me/matching?page=1&pageSize=10", TestClient.Json, _ct);
        Assert.Equal("Boy renamed", Assert.Single(list!.Items).BoyName);

        using var missing = await client.PutAsJsonAsync($"/api/v1/me/matching/{Guid.NewGuid()}",
            new MatchRequest(new MatchPartyRequest(null, Details("Boy", Gender.Male)), girl), TestClient.Json, _ct);
        await missing.ReadProblemAsync(HttpStatusCode.NotFound, _ct);
    }

    [Fact]
    public async Task Matching_validates_each_side()
    {
        var (client, _) = await SignedInAsync();
        using var _c = client;

        using var response = await client.PostAsJsonAsync("/api/v1/matching",
            new MatchRequest(new MatchPartyRequest(null, null), new MatchPartyRequest(null, Details("Girl", Gender.Female))), TestClient.Json, _ct);

        await response.ReadProblemAsync(HttpStatusCode.BadRequest, _ct);
    }

    [Fact]
    public async Task Matching_is_503_when_provider_down()
    {
        var (client, _) = await SignedInAsync();
        using var _c = client;

        using var response = await client.PostAsJsonAsync("/api/v1/matching",
            new MatchRequest(new MatchPartyRequest(null, Details(FakeAstrologyProvider.DownName, Gender.Male)), new MatchPartyRequest(null, Details("Girl", Gender.Female))),
            TestClient.Json, _ct);

        await response.ReadProblemAsync(HttpStatusCode.ServiceUnavailable, _ct);
    }

    [Fact]
    public async Task Panchang_is_cached_per_place_and_day()
    {
        var (client, _) = await SignedInAsync();
        using var _c = client;
        const string url = "/api/v1/panchang?date=2026-12-02&lat=25.3176&long=82.9739&tz=Asia/Kolkata";

        var first = await client.GetFromJsonAsync<PanchangResponse>(url, TestClient.Json, _ct);
        var second = await client.GetFromJsonAsync<PanchangResponse>(url.Replace("25.3176", "25.3201", StringComparison.Ordinal), TestClient.Json, _ct);

        Assert.Equal(1, factory.Astrology.Calls["25.32,82.97,Asia/Kolkata"]);
        Assert.Equal(first!.Panchang.Sunrise, second!.Panchang.Sunrise);
        Assert.Equal(24, second.Panchang.Tithi.Number);
        Assert.Equal(16, second.Panchang.Choghadiya.Count);
    }

    [Fact]
    public async Task Panchang_cached_without_choghadiya_is_recalculated()
    {
        var date = new DateOnly(2026, 12, 9);
        var place = new PlaceInput(22.5726, 88.3639, "Asia/Kolkata");
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var ok = await new FakeAstrologyProvider().GetPanchangAsync(date, place, _ct);
            // A row stored before Choghadiya existed: the JSON has no "choghadiya" or "nextSunrise".
            var old = System.Text.Json.Nodes.JsonNode.Parse(AstroJson.Serialize(ok.Result))!.AsObject();
            old.Remove("choghadiya");
            old.Remove("nextSunrise");
            db.PanchangCache.Add(new PanchangCache
            {
                DateLocal = date, PlaceKey = place.Key, Provider = "Fake", SettingsJson = AstroJson.Serialize(ok.Settings),
                ResultJson = old.ToJsonString(), RawJson = "{}",
            });
            await db.SaveChangesAsync(_ct);
        }

        var (client, _) = await SignedInAsync();
        using var _c = client;
        var response = await client.GetFromJsonAsync<PanchangResponse>("/api/v1/panchang?date=2026-12-09&lat=22.5726&long=88.3639", TestClient.Json, _ct);

        Assert.Equal(16, response!.Panchang.Choghadiya.Count);
        Assert.Equal(1, factory.Astrology.Calls[place.Key]);
    }

    [Fact]
    public async Task Panchang_serves_cache_when_provider_down()
    {
        // An older cached row (different settings) exists; the provider fails; the cached Panchang is served.
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var date = new DateOnly(FakeAstrologyProvider.DownYear, 3, 4);
            var place = new PlaceInput(19.076, 72.8777, "Asia/Kolkata");
            var ok = await new FakeAstrologyProvider().GetPanchangAsync(date.AddYears(1), place, _ct);
            db.PanchangCache.Add(new PanchangCache
            {
                DateLocal = date, PlaceKey = place.Key, Provider = "Fake", SettingsJson = "{\"old\":true}",
                ResultJson = AstroJson.Serialize(ok.Result with { Date = date }), RawJson = "{}",
            });
            await db.SaveChangesAsync(_ct);
        }

        var (client, _) = await SignedInAsync();
        using var _c = client;
        using var response = await client.GetAsync($"/api/v1/panchang?date={FakeAstrologyProvider.DownYear}-03-04&lat=19.076&long=72.8777", _ct);
        response.EnsureSuccessStatusCode();

        using var uncached = await client.GetAsync($"/api/v1/panchang?date=2026-12-02&lat={FakeAstrologyProvider.DownLatitude}&long=72.8777", _ct);
        await uncached.ReadProblemAsync(HttpStatusCode.ServiceUnavailable, _ct);
    }

    [Fact]
    public async Task Panchang_validates_query()
    {
        var (client, _) = await SignedInAsync();
        using var _c = client;
        using var response = await client.GetAsync("/api/v1/panchang?lat=95&long=80&tz=India/Kanpur", _ct);
        await response.ReadProblemAsync(HttpStatusCode.BadRequest, _ct);
    }

    [Fact]
    public async Task Horoscope_write_publish_and_read_publicly()
    {
        var admin = factory.CreateClient();
        var login = await admin.LoginAdminAsync(ApiFactory.AstrologerEmail, ApiFactory.AstrologerPassword, _ct);
        admin.WithToken(login.Tokens.AccessToken);
        const string date = "2030-01-15";

        using (var early = await admin.PostAsJsonAsync($"/api/v1/admin/horoscopes/{date}/publish", new PublishHoroscopeDayRequest(null), TestClient.Json, _ct))
        {
            var problem = await early.ReadProblemAsync(HttpStatusCode.Conflict, _ct);
            Assert.Equal("horoscope.incomplete", problem.GetProperty("code").GetString());
        }

        foreach (var sign in Enum.GetValues<ZodiacSign>())
        {
            using var put = await admin.PutAsJsonAsync($"/api/v1/admin/horoscopes/{date}/{sign.ToString().ToLowerInvariant()}",
                new SaveHoroscopeRequest($"Good day for {sign}.", $"{sign} के लिए शुभ दिन।"), TestClient.Json, _ct);
            put.EnsureSuccessStatusCode();
        }

        var anonymous = factory.CreateClient();
        var before = await anonymous.GetFromJsonAsync<List<HoroscopeDto>>($"/api/v1/horoscopes/daily?date={date}&sign=leo", TestClient.Json, _ct);
        Assert.False(Assert.Single(before!).Available);

        using (var publish = await admin.PostAsJsonAsync($"/api/v1/admin/horoscopes/{date}/publish", new PublishHoroscopeDayRequest(null), TestClient.Json, _ct))
        {
            publish.EnsureSuccessStatusCode();
        }

        var after = await anonymous.GetFromJsonAsync<List<HoroscopeDto>>($"/api/v1/horoscopes/daily?date={date}", TestClient.Json, _ct);
        Assert.Equal(12, after!.Count);
        Assert.All(after, h => Assert.True(h.Available));
        Assert.Equal("Leo के लिए शुभ दिन।", after[(int)ZodiacSign.Leo].TextHi);

        var calendar = await admin.GetFromJsonAsync<List<AdminHoroscopeDaySummary>>($"/api/v1/admin/horoscopes?from={date}&to={date}", TestClient.Json, _ct);
        Assert.Equal(12, Assert.Single(calendar!).Published);

        using var unauthorised = await anonymous.GetAsync($"/api/v1/admin/horoscopes/{date}", _ct);
        Assert.Equal(HttpStatusCode.Unauthorized, unauthorised.StatusCode);
    }

    [Fact]
    public async Task Generated_horoscope_review_edit_and_publish()
    {
        var admin = factory.CreateClient();
        var login = await admin.LoginAdminAsync(ApiFactory.AstrologerEmail, ApiFactory.AstrologerPassword, _ct);
        admin.WithToken(login.Tokens.AccessToken);
        const string date = "2032-02-10";

        AdminHoroscopeDto? generated;
        using (var regenerate = await admin.PostAsync($"/api/v1/admin/horoscopes/{date}/leo/regenerate", null, _ct))
        {
            regenerate.EnsureSuccessStatusCode();
            generated = await regenerate.Content.ReadFromJsonAsync<AdminHoroscopeDto>(TestClient.Json, _ct);
        }

        Assert.Equal((HoroscopeSource.Generated, HoroscopeStatus.NeedsReview), (generated!.Source, generated.Status));
        Assert.Equal(("offline", true), (generated.Generator, generated.IsTemplate));
        Assert.NotNull(generated.ContentEn);
        Assert.NotNull(generated.ContentHi);

        var queue = await admin.GetFromJsonAsync<PagedResult<AdminHoroscopeReviewItem>>("/api/v1/admin/horoscopes/review?period=daily", TestClient.Json, _ct);
        Assert.Contains(queue!.Items, i => i.Date == new DateOnly(2032, 2, 10) && i.Sign == ZodiacSign.Leo);

        var anonymous = factory.CreateClient();
        var hidden = await anonymous.GetFromJsonAsync<List<HoroscopeDto>>($"/api/v1/horoscopes/daily?date={date}&sign=leo", TestClient.Json, _ct);
        Assert.False(Assert.Single(hidden!).Available);

        var edited = generated.ContentEn! with { Overview = "Checked by the astrologer. " + generated.ContentEn!.Overview };
        using (var save = await admin.PutAsJsonAsync($"/api/v1/admin/horoscopes/{date}/leo/content",
            new SaveHoroscopeContentRequest(edited, generated.ContentHi!, true), TestClient.Json, _ct))
        {
            save.EnsureSuccessStatusCode();
            var saved = await save.Content.ReadFromJsonAsync<AdminHoroscopeDto>(TestClient.Json, _ct);
            Assert.Equal((HoroscopeSource.Manual, HoroscopeStatus.Published), (saved!.Source, saved.Status));
        }

        using var publicClient = factory.CreateClient();
        var shown = await publicClient.GetFromJsonAsync<List<HoroscopeDto>>($"/api/v1/horoscopes/daily?date={date}&sign=leo", TestClient.Json, _ct);
        var leo = Assert.Single(shown!);
        Assert.True(leo.Available);
        Assert.StartsWith("Checked by the astrologer.", leo.ContentEn!.Overview, StringComparison.Ordinal);
        Assert.NotNull(leo.ContentHi);

        using (var again = await admin.PostAsync($"/api/v1/admin/horoscopes/{date}/leo/regenerate", null, _ct))
        {
            var problem = await again.ReadProblemAsync(HttpStatusCode.Conflict, _ct);
            Assert.Equal("horoscope.published", problem.GetProperty("code").GetString());
        }

        var versions = await admin.GetFromJsonAsync<List<AdminHoroscopeVersionDto>>($"/api/v1/admin/horoscopes/{date}/leo/versions", TestClient.Json, _ct);
        Assert.Equal(
            [(3, HoroscopeVersionAction.Published), (2, HoroscopeVersionAction.Edited), (1, HoroscopeVersionAction.Generated)],
            versions!.Select(v => (v.Number, v.Action)));
        Assert.NotNull(versions);
        Assert.Equal(generated.TextEn, versions[2].TextEn);
        Assert.True(versions[2].IsTemplate);

        using var unauthorised = await anonymous.PostAsync($"/api/v1/admin/horoscopes/{date}/leo/regenerate", null, _ct);
        Assert.Equal(HttpStatusCode.Unauthorized, unauthorised.StatusCode);
    }

    [Fact]
    public async Task A_save_based_on_an_old_read_does_not_overwrite_a_newer_change()
    {
        var id = Guid.CreateVersion7();
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var astrologer = db.Astrologers.OrderBy(a => a.CreatedAt).Select(a => a.Id).First();
            db.Horoscopes.Add(new Horoscope { Id = id, AstrologerId = astrologer, Date = new DateOnly(2033, 3, 3), Sign = ZodiacSign.Leo, TextEn = "v1", TextHi = "v1" });
            await db.SaveChangesAsync(_ct);
        }

        using var slowScope = factory.Services.CreateScope();
        var slow = slowScope.ServiceProvider.GetRequiredService<AppDbContext>();
        var stale = await slow.Horoscopes.FindAsync([id], _ct);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            (await db.Horoscopes.FindAsync([id], _ct))!.TextEn = "astrologer edit";
            await db.SaveChangesAsync(_ct);
        }

        stale!.TextEn = "late regeneration";
        await Assert.ThrowsAsync<Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException>(() => slow.SaveChangesAsync(_ct));
    }

    [Fact]
    public async Task Regenerate_without_sky_data_is_503()
    {
        var admin = factory.CreateClient();
        var login = await admin.LoginAdminAsync(ApiFactory.AstrologerEmail, ApiFactory.AstrologerPassword, _ct);
        admin.WithToken(login.Tokens.AccessToken);

        using var response = await admin.PostAsync($"/api/v1/admin/horoscopes/{FakeAstrologyProvider.DownYear}-03-10/leo/regenerate", null, _ct);
        await response.ReadProblemAsync(HttpStatusCode.ServiceUnavailable, _ct);
    }

    [Fact]
    public async Task Monthly_horoscope_write_publish_and_read_publicly()
    {
        var admin = factory.CreateClient();
        var login = await admin.LoginAdminAsync(ApiFactory.AstrologerEmail, ApiFactory.AstrologerPassword, _ct);
        admin.WithToken(login.Tokens.AccessToken);
        const string month = "2031-03-01";

        foreach (var sign in Enum.GetValues<ZodiacSign>())
        {
            using var put = await admin.PutAsJsonAsync($"/api/v1/admin/horoscopes/{month}/{sign.ToString().ToLowerInvariant()}?period=monthly",
                new SaveHoroscopeRequest($"Good month for {sign}.", $"{sign} के लिए शुभ महीना।"), TestClient.Json, _ct);
            put.EnsureSuccessStatusCode();
        }

        using (var publish = await admin.PostAsJsonAsync($"/api/v1/admin/horoscopes/{month}/publish?period=monthly", new PublishHoroscopeDayRequest(null), TestClient.Json, _ct))
        {
            publish.EnsureSuccessStatusCode();
        }

        var anonymous = factory.CreateClient();
        var monthly = await anonymous.GetFromJsonAsync<List<HoroscopeDto>>("/api/v1/horoscopes/monthly?date=2031-03-20&sign=leo", TestClient.Json, _ct);
        var leo = Assert.Single(monthly!);
        Assert.True(leo.Available);
        Assert.Equal(new DateOnly(2031, 3, 1), leo.Date);

        var daily = await anonymous.GetFromJsonAsync<List<HoroscopeDto>>($"/api/v1/horoscopes/daily?date={month}&sign=leo", TestClient.Json, _ct);
        Assert.False(Assert.Single(daily!).Available);

        var yearly = await anonymous.GetFromJsonAsync<List<HoroscopeDto>>("/api/v1/horoscopes/yearly?date=2031-03-20", TestClient.Json, _ct);
        Assert.All(yearly!, h => Assert.False(h.Available));
    }

    [Fact]
    public async Task Admin_can_view_a_users_kundli()
    {
        var (client, userId) = await SignedInAsync();
        using var _c = client;
        var profile = await AddProfileAsync(client, Profile("For astrologer"));

        var admin = factory.CreateClient();
        var login = await admin.LoginAdminAsync(ApiFactory.AstrologerEmail, ApiFactory.AstrologerPassword, _ct);
        admin.WithToken(login.Tokens.AccessToken);

        var kundli = await admin.GetFromJsonAsync<KundliResponse>($"/api/v1/admin/users/{userId}/kundli/{profile.Id}", TestClient.Json, _ct);
        Assert.Equal(profile.Id, kundli!.BirthProfileId);

        // A user token cannot use the admin endpoint.
        using var forbidden = await client.GetAsync($"/api/v1/admin/users/{userId}/kundli/{profile.Id}", _ct);
        Assert.Equal(HttpStatusCode.Forbidden, forbidden.StatusCode);
    }

    [Fact]
    public async Task Saturn_table_is_503_until_built_then_open_to_guests()
    {
        using var client = factory.CreateClient();
        using (var before = await client.GetAsync("/api/v1/transits/saturn", _ct))
        {
            Assert.Equal(HttpStatusCode.ServiceUnavailable, before.StatusCode);
        }

        using (var scope = factory.Services.CreateScope())
        {
            Assert.True(await scope.ServiceProvider.GetRequiredService<TransitService>().EnsureAsync(Planet.Saturn, _ct));
        }

        using var response = await client.GetAsync("/api/v1/transits/saturn", _ct);
        response.EnsureSuccessStatusCode();
        var body = await response.Content.ReadFromJsonAsync<TransitTableResponse>(TestClient.Json, _ct);
        Assert.Equal(Planet.Saturn, body!.Table.Planet);
        Assert.Equal(ZodiacSign.Aquarius, body.Table.StartSign);
        Assert.Equal(new SignIngress(new DateTimeOffset(2025, 3, 29, 16, 17, 0, TimeSpan.Zero), ZodiacSign.Pisces, false), Assert.Single(body.Table.Ingresses));
        Assert.Equal("Fake", body.Provider);
        Assert.Equal(86400, response.Headers.CacheControl?.MaxAge?.TotalSeconds);
    }
}
