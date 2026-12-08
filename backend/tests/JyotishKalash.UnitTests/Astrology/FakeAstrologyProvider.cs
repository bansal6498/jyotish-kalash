using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Infrastructure.Astrology;

namespace JyotishKalash.UnitTests.Astrology;

/// <summary>Returns the fixture chart; can be switched to fail like a VedAstro outage.</summary>
internal sealed class FakeAstrologyProvider : IAstrologyProvider
{
    public bool Down { get; set; }

    public int ChartCalls { get; private set; }

    public string Name => "Fake";

    public AstrologySettings Settings { get; set; } = new("LAHIRI", "Mean", "VimshottariJanma", "TrueSiderealSolar", GunaMilan.TablesVersion);

    public Task<ProviderResult<ChartResult>> GetChartAsync(BirthInput input, CancellationToken cancellationToken)
    {
        ChartCalls++;
        if (Down)
        {
            throw new AstrologyProviderException("down");
        }

        var chart = VedAstroMapper.MapChart(
            Fixtures.Planets(),
            Fixtures.Payload("AllHouseData", "AllHouseData"),
            Fixtures.Payload("DasaForLife-depth1", "DasaForLife"),
            60,
            input.BirthTime is null);
        return Task.FromResult(new ProviderResult<ChartResult>(chart, "{}", Settings));
    }

    public Task<ProviderResult<MatchResult>> GetMatchAsync(BirthInput boy, BirthInput girl, CancellationToken cancellationToken) =>
        throw new NotSupportedException();

    public Task<ProviderResult<PanchangResult>> GetPanchangAsync(DateOnly localDate, PlaceInput place, CancellationToken cancellationToken) =>
        throw new NotSupportedException();

    public int TransitCalls { get; private set; }

    /// <summary>Saturn in Aquarius from the range start, Pisces from 2025-03-29 16:17 UTC; one retrograde spell.</summary>
    public Task<ProviderResult<TransitTable>> GetTransitTableAsync(Planet planet, DateTimeOffset rangeStart, DateTimeOffset rangeEnd, CancellationToken cancellationToken)
    {
        TransitCalls++;
        if (Down)
        {
            throw new AstrologyProviderException("down");
        }

        var table = new TransitTable(
            planet,
            rangeStart,
            rangeEnd,
            ZodiacSign.Aquarius,
            false,
            [new SignIngress(new DateTimeOffset(2025, 3, 29, 16, 17, 0, TimeSpan.Zero), ZodiacSign.Pisces, false)],
            [
                new PlanetStation(new DateTimeOffset(2025, 7, 13, 4, 0, 0, TimeSpan.Zero), true),
                new PlanetStation(new DateTimeOffset(2025, 11, 28, 8, 0, 0, TimeSpan.Zero), false),
            ]);
        return Task.FromResult(new ProviderResult<TransitTable>(table, "{}", Settings));
    }
}
