using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Infrastructure.Astrology;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace JyotishKalash.UnitTests.Astrology;

/// <summary>Cache misses: one provider call per place and day, and fast failure while the provider is down.</summary>
public sealed class PanchangServiceTests
{
    private static readonly DateOnly Day = new(2026, 12, 2);
    private static readonly TimeSpan Ist = TimeSpan.FromMinutes(330);

    [Fact]
    public async Task Concurrent_misses_for_one_place_call_the_provider_once()
    {
        var clock = TestDb.Clock();
        var dbName = Guid.NewGuid().ToString();
        var gate = new PanchangMissGate();
        var release = new TaskCompletionSource();
        var provider = new FakeAstrologyProvider
        {
            Panchang = async (date, place, ct) =>
            {
                await release.Task.WaitAsync(ct);
                return Result(date, place);
            },
        };
        var query = new PanchangQuery { Date = Day, Lat = 28.6139, Long = 77.209, Tz = "Asia/Kolkata" };

        // Each request has its own DbContext, as in the API.
        var calls = Enumerable.Range(0, 20)
            .Select(_ => Service(TestDb.Create(clock, dbName), provider, clock, gate).GetAsync(query, CancellationToken.None))
            .ToList();
        await Task.Delay(50, TestContext.Current.CancellationToken);
        release.SetResult();
        var results = await Task.WhenAll(calls);

        Assert.Equal(1, provider.PanchangCalls);
        Assert.All(results, r => Assert.Equal(Day, r.Panchang.Date));

        // Another place is not held up by the first and gets its own call.
        await Service(TestDb.Create(clock, dbName), provider, clock, gate)
            .GetAsync(query with { Lat = 19.07, Long = 72.88 }, CancellationToken.None);
        Assert.Equal(2, provider.PanchangCalls);
    }

    [Fact]
    public async Task A_provider_failure_is_remembered_briefly_for_that_place()
    {
        var clock = TestDb.Clock();
        var dbName = Guid.NewGuid().ToString();
        var gate = new PanchangMissGate();
        var provider = new FakeAstrologyProvider { Down = true, Panchang = (date, place, _) => Task.FromResult(Result(date, place)) };
        var query = new PanchangQuery { Date = Day, Lat = 28.6139, Long = 77.209, Tz = "Asia/Kolkata" };
        PanchangService Fresh() => Service(TestDb.Create(clock, dbName), provider, clock, gate);

        await Assert.ThrowsAsync<AstrologyUnavailableException>(() => Fresh().GetAsync(query, CancellationToken.None));
        provider.Down = false;
        await Assert.ThrowsAsync<AstrologyUnavailableException>(() => Fresh().GetAsync(query, CancellationToken.None));
        Assert.Equal(1, provider.PanchangCalls);

        clock.Advance(PanchangMissGate.FailureMemory);
        var ok = await Fresh().GetAsync(query, CancellationToken.None);
        Assert.Equal(Day, ok.Panchang.Date);
        Assert.Equal(2, provider.PanchangCalls);
    }

    private static PanchangService Service(
        Infrastructure.Persistence.AppDbContext db, FakeAstrologyProvider provider, Microsoft.Extensions.Time.Testing.FakeTimeProvider clock, PanchangMissGate gate) =>
        new(db, provider, clock, Options.Create(new AstrologyOptions()), gate, NullLogger<PanchangService>.Instance);

    private static PanchangResult Result(DateOnly date, PlaceInput place) =>
        VedAstroMapper.MapPanchang(
            date,
            place,
            new DateTimeOffset(2026, 12, 2, 7, 1, 0, Ist),
            new DateTimeOffset(2026, 12, 2, 17, 19, 0, Ist),
            new DateTimeOffset(2026, 12, 3, 7, 2, 0, Ist),
            Fixtures.Payload("PanchangaTable", "PanchangaTable"),
            VedAstroMapper.ParseTransits(Fixtures.Payload("Transit", "GetConstellationTransitStartTime"))[0].Time,
            new DateTimeOffset(2026, 12, 2, 18, 40, 0, Ist),
            (LunarMonth.Kartika, false));
}
