using JyotishKalash.Application.Astrology;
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
}
