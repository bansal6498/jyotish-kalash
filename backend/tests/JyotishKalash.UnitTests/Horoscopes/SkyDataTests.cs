using System.Net;
using System.Text;
using System.Text.Json;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Horoscopes;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Infrastructure.Astrology;
using JyotishKalash.Infrastructure.Persistence;
using JyotishKalash.UnitTests.Astrology;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;

namespace JyotishKalash.UnitTests.Horoscopes;

public sealed class SkyDataTests
{
    private static readonly DateOnly Day = new(2026, 12, 10);

    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;
    private readonly FakeTimeProvider _clock = TestDb.Clock();
    private readonly AppDbContext _db;
    private readonly FakeAstrologyProvider _provider = new();
    private readonly SkyDataService _service;

    public SkyDataTests()
    {
        _db = TestDb.Create(_clock);
        _service = new SkyDataService(_db, _provider, _clock, Options.Create(new HoroscopeOptions()), NullLogger<SkyDataService>.Instance);
    }

    [Fact]
    public void Snapshot_is_taken_at_six_ist() =>
        Assert.Equal(new DateTimeOffset(2026, 12, 10, 0, 30, 0, TimeSpan.Zero), _service.MomentOf(Day).ToUniversalTime());

    [Fact]
    public async Task Stored_date_is_never_fetched_again()
    {
        _provider.Sky[_service.MomentOf(Day)] = SkyBuilder.Planets();

        var first = await _service.GetAsync(Day, _ct);
        var second = await _service.GetAsync(Day, _ct);
        var range = await _service.GetRangeAsync(Day, Day, _ct);

        Assert.Equal(1, _provider.SkyCalls);
        Assert.Equal(9, first.Planets.Count);
        Assert.Equal(first.Planets, second.Planets);
        Assert.Single(range);
        var row = await _db.SkySnapshots.SingleAsync(_ct);
        Assert.Equal("28.6139,77.2090,Asia/Kolkata", row.PlaceKey);
        Assert.Equal("LAHIRI", row.Ayanamsa);
    }

    [Fact]
    public async Task Failure_is_stored_as_missing_and_retried_next_time()
    {
        var ex = await Assert.ThrowsAsync<SkyDataMissingException>(() => _service.GetAsync(Day, _ct));
        Assert.Equal(Day, ex.Date);
        var row = await _db.SkySnapshots.SingleAsync(_ct);
        Assert.Equal(SkySnapshotStatus.Missing, row.Status);
        Assert.Equal(1, row.Attempts);
        Assert.Equal([Day], await _service.MissingDatesAsync(Day, Day, _ct));

        _provider.Sky[_service.MomentOf(Day)] = SkyBuilder.Planets();
        var snapshot = await _service.GetAsync(Day, _ct);

        Assert.Equal(2, _provider.SkyCalls);
        Assert.Equal(SkySnapshotStatus.Ok, row.Status);
        Assert.Equal(2, row.Attempts);
        Assert.Null(row.LastError);
        Assert.Equal(ZodiacSign.Pisces, snapshot[Planet.Saturn].Sign);
        Assert.Empty(await _service.MissingDatesAsync(Day, Day, _ct));
    }

    [Fact]
    public async Task Other_ayanamsa_is_a_different_cache_entry()
    {
        _provider.Sky[_service.MomentOf(Day)] = SkyBuilder.Planets();
        await _service.GetAsync(Day, _ct);

        _provider.Settings = _provider.Settings with { Ayanamsa = "RAMAN" };
        await _service.GetAsync(Day, _ct);

        Assert.Equal(2, _provider.SkyCalls);
        Assert.Equal(2, await _db.SkySnapshots.CountAsync(_ct));
    }

    [Theory]
    [InlineData("", null, 5)]
    [InlineData("key", null, null)]
    [InlineData("key", 120, 120)]
    [InlineData("", 3, 3)]
    public void Request_budget_defaults_to_the_free_tier_without_a_key(string key, int? configured, int? expected)
    {
        using var limit = new VedAstroRateLimit(Options.Create(new VedAstroOptions { ApiKey = key, RequestsPerMinute = configured }));
        Assert.Equal(expected, limit.PerMinute);
    }

    [Fact]
    public async Task Request_budget_makes_extra_calls_wait()
    {
        using var limit = new VedAstroRateLimit(Options.Create(new VedAstroOptions { RequestsPerMinute = 2 }));
        using var a = await limit.AcquireAsync(_ct);
        using var b = await limit.AcquireAsync(_ct);

        var third = limit.AcquireAsync(_ct).AsTask();
        await Task.Delay(200, _ct);

        Assert.False(third.IsCompleted);
    }

    /// <summary>Contract: the provider sends the documented request and maps the recorded VedAstro responses.</summary>
    [Fact]
    public async Task Provider_calls_all_planet_data_for_each_graha_and_maps_recorded_responses()
    {
        var handler = new RecordedVedAstro();
        using var http = new HttpClient(handler) { BaseAddress = new Uri("https://vedastro.test/api/") };
        var provider = new VedAstroProvider(new VedAstroClient(http), Options.Create(new AstrologyOptions()));
        var moment = new DateTimeOffset(2026, 12, 10, 6, 0, 0, TimeSpan.FromMinutes(330));

        var result = await provider.GetSkyPositionsAsync(moment, 28.6139, 77.209, _ct);

        Assert.Equal(9, handler.Bodies.Count);
        foreach (var body in handler.Bodies)
        {
            Assert.Equal("LAHIRI", body.GetProperty("Ayanamsa").GetString());
            Assert.Equal("06:00 10/12/2026 +05:30", body.GetProperty("Time").GetProperty("StdTime").GetString());
            Assert.Equal(28.6139, body.GetProperty("Time").GetProperty("Location").GetProperty("Latitude").GetDouble());
        }

        Assert.Equal(Enum.GetValues<Planet>(), result.Result.Select(p => p.Planet).Order());
        var chart = VedAstroMapper.MapChart(Fixtures.Planets(), Fixtures.Payload("AllHouseData", "AllHouseData"), Fixtures.Payload("DasaForLife-depth1", "DasaForLife"), 60, false);
        foreach (var planet in result.Result)
        {
            var expected = chart.Planets.First(p => p.Planet == planet.Planet);
            Assert.Equal(expected.Sign, planet.Sign);
            Assert.Equal(expected.Longitude, planet.Longitude, 6);
            Assert.Equal(expected.Nakshatra, planet.Nakshatra);
            Assert.Equal(expected.Pada, planet.Pada);
            Assert.Equal(expected.IsRetrograde, planet.IsRetrograde);
        }

        Assert.True(result.Result.First(p => p.Planet == Planet.Rahu).IsRetrograde);
        Assert.NotNull(result.Result.First(p => p.Planet == Planet.Moon).Speed);
    }

    /// <summary>Answers AllPlanetData with the saved fixture for the requested planet; records each body.</summary>
    private sealed class RecordedVedAstro : HttpMessageHandler
    {
        public List<JsonElement> Bodies { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Assert.EndsWith("/Calculate/AllPlanetData", request.RequestUri!.AbsolutePath, StringComparison.Ordinal);
            var body = JsonDocument.Parse(await request.Content!.ReadAsStringAsync(cancellationToken)).RootElement.Clone();
            lock (Bodies)
            {
                Bodies.Add(body);
            }

            var planet = body.GetProperty("PlanetName").GetProperty("Name").GetString();
            var file = Path.Combine(AppContext.BaseDirectory, "Astrology", "Fixtures", $"AllPlanetData-{planet}.json");
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(await File.ReadAllTextAsync(file, cancellationToken), Encoding.UTF8, "application/json"),
            };
        }
    }
}
