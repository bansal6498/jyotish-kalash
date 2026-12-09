using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.Application.Horoscopes;

/// <summary>A graha's position at one moment (sidereal, geocentric).</summary>
/// <param name="Planet">Graha.</param>
/// <param name="Sign">Rasi sign.</param>
/// <param name="DegreeInSign">Degrees within the sign, 0–30.</param>
/// <param name="Longitude">Sidereal longitude, 0–360.</param>
/// <param name="Nakshatra">Nakshatra.</param>
/// <param name="Pada">Pada 1–4.</param>
/// <param name="IsRetrograde">Moving backwards (from the sign of the speed; Rahu and Ketu always).</param>
/// <param name="IsCombust">Combust, as the provider reports it.</param>
/// <param name="Speed">Degrees per day; null if the provider gave none.</param>
public sealed record SkyPlanet(
    Planet Planet,
    ZodiacSign Sign,
    double DegreeInSign,
    double Longitude,
    Nakshatra Nakshatra,
    int Pada,
    bool IsRetrograde,
    bool IsCombust,
    double? Speed);

/// <summary>All nine grahas for a local date at the reference place and time.</summary>
/// <param name="Date">Local date.</param>
/// <param name="Moment">Moment of the positions (UTC).</param>
/// <param name="Planets">The nine grahas, Sun to Ketu.</param>
public sealed record SkySnapshot(DateOnly Date, DateTimeOffset Moment, IReadOnlyList<SkyPlanet> Planets)
{
    public SkyPlanet this[Planet planet] => Planets.First(p => p.Planet == planet);
}

/// <summary>Sky data for a date could not be fetched (after retries); the job tries again on its next run.</summary>
public sealed class SkyDataMissingException(DateOnly date, string reason)
    : Exception($"Sky data for {date:yyyy-MM-dd} is missing: {reason}")
{
    public DateOnly Date { get; } = date;
}
