using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Infrastructure.Astrology;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;

namespace JyotishKalash.UnitTests.Astrology;

public sealed class TransitTests
{
    private static readonly DateTimeOffset T0 = new(2000, 1, 1, 0, 0, 0, TimeSpan.Zero);

    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;

    private static DateTimeOffset Utc(int y, int mo, int d, int h, int mi) => new(y, mo, d, h, mi, 0, TimeSpan.Zero);

    [Fact]
    public void Sign_boundaries_map_from_the_saved_VedAstro_response()
    {
        var stays = VedAstroMapper.ParseSignBoundaries(Fixtures.Payload("PlanetSignBoundaries-Saturn", "PlanetSignBoundaries"), Planet.Saturn);

        Assert.Equal(
            [
                (ZodiacSign.Aquarius, Utc(2024, 1, 1, 0, 0)),
                (ZodiacSign.Pisces, Utc(2025, 3, 29, 16, 17)),
                (ZodiacSign.Aries, Utc(2027, 6, 2, 23, 57)),
                (ZodiacSign.Pisces, Utc(2027, 10, 20, 1, 42)),
            ],
            stays.Select(s => (s.Sign, s.Start)));
        Assert.Equal(Utc(2028, 1, 1, 0, 0), stays[^1].End);
    }

    [Fact]
    public void Ingresses_merge_chunk_edges_and_mark_retrograde_re_entries()
    {
        var (start, ingresses) = TransitTable.IngressesFrom(
        [
            (ZodiacSign.Aquarius, Utc(2024, 1, 1, 0, 0)),
            (ZodiacSign.Pisces, Utc(2025, 3, 29, 16, 17)),
            (ZodiacSign.Pisces, Utc(2026, 1, 1, 0, 0)), // next chunk starts mid-stay
            (ZodiacSign.Aries, Utc(2027, 6, 2, 23, 57)),
            (ZodiacSign.Pisces, Utc(2027, 10, 20, 1, 42)),
            (ZodiacSign.Aries, Utc(2028, 2, 23, 14, 30)),
        ]);

        Assert.Equal(ZodiacSign.Aquarius, start);
        Assert.Equal(
            [
                new SignIngress(Utc(2025, 3, 29, 16, 17), ZodiacSign.Pisces, false),
                new SignIngress(Utc(2027, 6, 2, 23, 57), ZodiacSign.Aries, false),
                new SignIngress(Utc(2027, 10, 20, 1, 42), ZodiacSign.Pisces, true),
                new SignIngress(Utc(2028, 2, 23, 14, 30), ZodiacSign.Aries, false),
            ],
            ingresses);
    }

    [Fact]
    public void Pisces_to_Aries_is_direct_and_Aries_to_Pisces_is_retrograde()
    {
        var (_, forward) = TransitTable.IngressesFrom([(ZodiacSign.Pisces, T0), (ZodiacSign.Aries, T0.AddDays(1))]);
        var (_, back) = TransitTable.IngressesFrom([(ZodiacSign.Aries, T0), (ZodiacSign.Pisces, T0.AddDays(1))]);

        Assert.False(Assert.Single(forward).Retrograde);
        Assert.True(Assert.Single(back).Retrograde);
    }

    [Fact]
    public async Task Stations_are_found_within_the_tolerance()
    {
        // Speed with a 365-day cycle: zero (retrograde) at day 100, (direct) at day 240, then every 365 days.
        double SpeedDays(double days)
        {
            var phase = ((days - 100) % 365 + 365) % 365;
            return phase < 140 ? -Math.Sin(Math.PI * phase / 140) : Math.Sin(Math.PI * (phase - 140) / 225);
        }

        var calls = 0;
        var result = await StationFinder.FindAsync(T0, T0.AddDays(1000), TimeSpan.FromDays(40), TimeSpan.FromHours(1), t =>
        {
            Interlocked.Increment(ref calls);
            return Task.FromResult(SpeedDays((t - T0).TotalDays));
        });

        double[] expected = [100, 240, 465, 605, 830, 970];
        Assert.False(result.StartRetrograde);
        Assert.Equal(expected.Length, result.Stations.Count);
        for (var i = 0; i < expected.Length; i++)
        {
            Assert.InRange((result.Stations[i].Time - T0.AddDays(expected[i])).Duration(), TimeSpan.Zero, TimeSpan.FromHours(1));
            Assert.Equal(i % 2 == 0, result.Stations[i].Retrograde);
        }

        // 26 samples plus a handful of refining probes per station.
        Assert.InRange(calls, 26, 26 + (expected.Length * 12));
        Assert.Equal(calls, result.Probes.Count);
    }

    [Fact]
    public async Task Table_is_built_once_and_served_from_the_database()
    {
        var clock = TestDb.Clock();
        await using var db = TestDb.Create(clock);
        var provider = new FakeAstrologyProvider();
        var service = Service(db, provider, clock);

        await Assert.ThrowsAsync<AstrologyUnavailableException>(() => service.GetAsync(Planet.Saturn, _ct));
        Assert.True(await service.EnsureAsync(Planet.Saturn, _ct));
        Assert.False(await service.EnsureAsync(Planet.Saturn, _ct));

        var response = await service.GetAsync(Planet.Saturn, _ct);
        Assert.Equal(1, provider.TransitCalls);
        Assert.Equal("LAHIRI", response.Ayanamsa);
        Assert.Equal(new DateTimeOffset(1900, 1, 1, 0, 0, 0, TimeSpan.Zero), response.Table.From);
        Assert.Equal(new DateTimeOffset(2201, 1, 1, 0, 0, 0, TimeSpan.Zero), response.Table.To);
        Assert.Equal(ZodiacSign.Pisces, Assert.Single(response.Table.Ingresses).Sign);
        Assert.Equal(2, response.Table.Stations.Count);
    }

    [Fact]
    public async Task A_new_ayanamsa_or_range_rebuilds_the_table()
    {
        var clock = TestDb.Clock();
        await using var db = TestDb.Create(clock);
        var provider = new FakeAstrologyProvider();
        await Service(db, provider, clock).EnsureAsync(Planet.Saturn, _ct);

        provider.Settings = provider.Settings with { Ayanamsa = "RAMAN" };
        Assert.True(await Service(db, provider, clock).EnsureAsync(Planet.Saturn, _ct));

        var longer = new AstrologyOptions { TransitTableEnd = new DateOnly(2301, 1, 1) };
        Assert.True(await Service(db, provider, clock, longer).EnsureAsync(Planet.Saturn, _ct));
        Assert.Equal(3, provider.TransitCalls);
        Assert.Single(db.TransitTables);
        Assert.Equal("RAMAN", (await Service(db, provider, clock).GetAsync(Planet.Saturn, _ct)).Ayanamsa);
    }

    [Fact]
    public async Task Provider_failure_leaves_the_old_table_served()
    {
        var clock = TestDb.Clock();
        await using var db = TestDb.Create(clock);
        var provider = new FakeAstrologyProvider();
        await Service(db, provider, clock).EnsureAsync(Planet.Saturn, _ct);

        provider.Settings = provider.Settings with { Ayanamsa = "RAMAN" };
        provider.Down = true;
        await Assert.ThrowsAsync<AstrologyProviderException>(() => Service(db, provider, clock).EnsureAsync(Planet.Saturn, _ct));

        Assert.Equal("LAHIRI", (await Service(db, provider, clock).GetAsync(Planet.Saturn, _ct)).Ayanamsa);
    }

    private static TransitService Service(AppDbContext db, FakeAstrologyProvider provider, FakeTimeProvider clock, AstrologyOptions? options = null) =>
        new(db, provider, clock, Options.Create(options ?? new AstrologyOptions()), NullLogger<TransitService>.Instance);
}
