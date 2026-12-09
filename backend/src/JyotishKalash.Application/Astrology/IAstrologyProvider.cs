using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.Application.Astrology;

/// <summary>
/// The only way the API gets astrology calculations. Phase 1: VedAstro. Phase 2 adds our own engine behind the same
/// interface, so apps and stored results don't change.
/// </summary>
public interface IAstrologyProvider
{
    /// <summary>Provider name stored with each result, e.g. <c>VedAstro</c>.</summary>
    string Name { get; }

    /// <summary>Settings this provider calculates with.</summary>
    AstrologySettings Settings { get; }

    /// <exception cref="AstrologyProviderException">The provider failed or is unreachable.</exception>
    Task<ProviderResult<ChartResult>> GetChartAsync(BirthInput input, CancellationToken cancellationToken);

    /// <exception cref="AstrologyProviderException">The provider failed or is unreachable.</exception>
    Task<ProviderResult<MatchResult>> GetMatchAsync(BirthInput boy, BirthInput girl, CancellationToken cancellationToken);

    /// <exception cref="AstrologyProviderException">The provider failed or is unreachable.</exception>
    Task<ProviderResult<PanchangResult>> GetPanchangAsync(DateOnly localDate, PlaceInput place, CancellationToken cancellationToken);

    /// <summary>Every sign change (to the minute) and station of <paramref name="planet"/> from <paramref name="rangeStart"/> to <paramref name="rangeEnd"/> (UTC).</summary>
    /// <exception cref="AstrologyProviderException">The provider failed or is unreachable.</exception>
    Task<ProviderResult<TransitTable>> GetTransitTableAsync(Planet planet, DateTimeOffset rangeStart, DateTimeOffset rangeEnd, CancellationToken cancellationToken);

    /// <summary>Sign, degree, nakshatra, retrograde and combust flags of all nine grahas at <paramref name="moment"/>, seen from the place.</summary>
    /// <exception cref="AstrologyProviderException">The provider failed or is unreachable.</exception>
    Task<ProviderResult<IReadOnlyList<Horoscopes.SkyPlanet>>> GetSkyPositionsAsync(DateTimeOffset moment, double latitude, double longitude, CancellationToken cancellationToken);
}

/// <summary>The astrology provider failed (HTTP error, timeout, open circuit, or an unexpected response).</summary>
public sealed class AstrologyProviderException(string message, Exception? inner = null) : Exception(message, inner);
