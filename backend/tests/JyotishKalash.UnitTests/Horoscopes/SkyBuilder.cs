using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Horoscopes;
using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.UnitTests.Horoscopes;

/// <summary>Hand-made skies for engine tests. Longitudes are sidereal degrees (0 = 0° Aries).</summary>
internal static class SkyBuilder
{
    /// <summary>A plausible mid-December 2026 sky (Saturn in Pisces, Jupiter in Cancer).</summary>
    public static readonly IReadOnlyDictionary<Planet, double> Default = new Dictionary<Planet, double>
    {
        [Planet.Sun] = 234, // Scorpio 24°
        [Planet.Moon] = 100, // Cancer 10°
        [Planet.Mars] = 250, // Sagittarius 10°
        [Planet.Mercury] = 225, // Scorpio 15°
        [Planet.Jupiter] = 112, // Cancer 22°
        [Planet.Venus] = 200, // Libra 20°
        [Planet.Saturn] = 335, // Pisces 5°
        [Planet.Rahu] = 295, // Capricorn 25°
        [Planet.Ketu] = 115, // Cancer 25°
    };

    public static IReadOnlyList<SkyPlanet> Planets(params (Planet Planet, double Longitude)[] overrides) =>
        Planets(overrides.ToDictionary(o => o.Planet, o => o.Longitude), new HashSet<Planet>());

    public static IReadOnlyList<SkyPlanet> Planets(IReadOnlyDictionary<Planet, double> overrides, IReadOnlySet<Planet> retrograde, IReadOnlySet<Planet>? combust = null) =>
        Enum.GetValues<Planet>().Select(p =>
        {
            var lon = overrides.TryGetValue(p, out var o) ? o : Default[p];
            lon = ((lon % 360) + 360) % 360;
            var (nakshatra, pada) = Zodiac.NakshatraAt(lon);
            var retro = p is Planet.Rahu or Planet.Ketu || retrograde.Contains(p);
            return new SkyPlanet(p, (ZodiacSign)(int)(lon / 30), lon % 30, lon, nakshatra, pada, retro, combust?.Contains(p) ?? false, retro ? -0.05 : 1);
        }).ToList();

    public static SkySnapshot Snapshot(DateOnly date, params (Planet Planet, double Longitude)[] overrides) =>
        new(date, new DateTimeOffset(date.ToDateTime(new TimeOnly(0, 30)), TimeSpan.Zero), Planets(overrides));

    public static SkySnapshot Snapshot(DateOnly date, IReadOnlyDictionary<Planet, double> longitudes, IReadOnlySet<Planet>? retrograde = null) =>
        new(date, new DateTimeOffset(date.ToDateTime(new TimeOnly(0, 30)), TimeSpan.Zero), Planets(longitudes, retrograde ?? new HashSet<Planet>()));
}
