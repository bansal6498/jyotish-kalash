using System.Globalization;
using System.Text.Json;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Domain.Common;
using JyotishKalash.Infrastructure.Astrology;
using Microsoft.Extensions.Options;

namespace JyotishKalash.UnitTests.Astrology;

/// <summary>
/// Golden set (Astrology/golden-set.json): reference charts from the owner's AstroSage reports (Lahiri). Names and places
/// are left out. D9 signs are derived from the reference longitudes with the standard navamsa rule.
/// The file is checked for internal consistency offline; the comparison with VedAstro runs only when
/// <c>VEDASTRO_API_KEY</c> is set (12 calls per chart).
/// </summary>
public sealed class GoldenSetTests
{
    /// <summary>Degrees allowed between the reference and VedAstro (ayanamsa implementations differ by well under 1′).</summary>
    private const double PlanetTolerance = 0.05;

    /// <summary>Lagna moves ~1° per 4 minutes; the reference coordinates are rounded to 1′.</summary>
    private const double LagnaTolerance = 0.1;

    /// <summary>
    /// Mahadasha dates differ by up to ~6 days (seen 2026-12-02): AstroSage counts fixed 365.25-day years, while the true solar
    /// year (astrologer's choice) measures the part-year by the Sun's actual motion, which runs fast or slow by season; and
    /// VedAstro's Lahiri puts the Moon ~20″ further on (≈ 1–3 days of dasha balance).
    /// </summary>
    private const int DashaDaysTolerance = 7;

    public sealed record GoldenLagna(ZodiacSign Sign, double DegreeInSign, Nakshatra Nakshatra, int Pada, ZodiacSign Navamsa);

    public sealed record GoldenPlanet(Planet Planet, ZodiacSign Sign, double DegreeInSign, Nakshatra Nakshatra, int Pada, bool IsRetrograde, ZodiacSign Navamsa);

    public sealed record GoldenDasha(Planet Lord, DateOnly End);

    public sealed record GoldenChart(
        string Name,
        string Source,
        DateOnly BirthDate,
        TimeOnly BirthTime,
        double Latitude,
        double Longitude,
        string TimeZoneId,
        GoldenLagna Lagna,
        IReadOnlyList<GoldenPlanet> Planets,
        IReadOnlyList<GoldenDasha> Mahadashas,
        int MarsHouseFromLagna,
        int MarsHouseFromMoon);

    private static List<GoldenChart> Load() =>
        JsonSerializer.Deserialize<List<GoldenChart>>(
            File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Astrology", "golden-set.json")), AstroJson.Options) ?? [];

    private static double Full(ZodiacSign sign, double degree) => ((int)sign * 30) + degree;

    private static ZodiacSign NavamsaOf(double longitude) => (ZodiacSign)((int)Math.Floor(longitude * 9 / 30) % 12);

    [Fact]
    public void Golden_file_is_consistent()
    {
        var golden = Load();
        Assert.NotEmpty(golden);

        foreach (var g in golden)
        {
            Assert.Equal(Enum.GetValues<Planet>().Order(), g.Planets.Select(p => p.Planet).Order());

            var lagnaLongitude = Full(g.Lagna.Sign, g.Lagna.DegreeInSign);
            Assert.Equal((g.Lagna.Nakshatra, g.Lagna.Pada), Zodiac.NakshatraAt(lagnaLongitude));
            Assert.Equal(g.Lagna.Navamsa, NavamsaOf(lagnaLongitude));

            foreach (var p in g.Planets)
            {
                var longitude = Full(p.Sign, p.DegreeInSign);
                Assert.True((p.Nakshatra, p.Pada) == Zodiac.NakshatraAt(longitude), $"{g.Name} {p.Planet}: nakshatra/pada do not match its degree");
                Assert.Equal(p.Navamsa, NavamsaOf(longitude));
            }

            var by = g.Planets.ToDictionary(p => p.Planet);
            var nodes = Full(by[Planet.Ketu].Sign, by[Planet.Ketu].DegreeInSign) - Full(by[Planet.Rahu].Sign, by[Planet.Rahu].DegreeInSign);
            Assert.Equal(180, ((nodes % 360) + 360) % 360, 3);

            // Dasha starts with the Moon's nakshatra lord and follows the Vimshottari order.
            Assert.Equal(Zodiac.LordOf(by[Planet.Moon].Nakshatra), g.Mahadashas[0].Lord);
            for (var i = 1; i < g.Mahadashas.Count; i++)
            {
                var previous = Array.IndexOf(VimshottariOrder, g.Mahadashas[i - 1].Lord);
                Assert.Equal(VimshottariOrder[(previous + 1) % 9], g.Mahadashas[i].Lord);
            }

            Assert.Equal(g.MarsHouseFromLagna, Zodiac.HouseFrom(g.Lagna.Sign, by[Planet.Mars].Sign));
            Assert.Equal(g.MarsHouseFromMoon, Zodiac.HouseFrom(by[Planet.Moon].Sign, by[Planet.Mars].Sign));
        }
    }

    private static readonly Planet[] VimshottariOrder =
        [Planet.Ketu, Planet.Venus, Planet.Sun, Planet.Moon, Planet.Mars, Planet.Rahu, Planet.Jupiter, Planet.Saturn, Planet.Mercury];

    [Fact]
    public async Task VedAstro_matches_the_golden_set()
    {
        var key = Environment.GetEnvironmentVariable("VEDASTRO_API_KEY");
        var golden = Load();
        if (string.IsNullOrEmpty(key) || golden.Count == 0)
        {
            Assert.Skip("Needs VEDASTRO_API_KEY (calls the live VedAstro API).");
        }

        using var http = new HttpClient { BaseAddress = new Uri("https://vedastro.zaishi.net/api/"), Timeout = TimeSpan.FromSeconds(30) };
        http.DefaultRequestHeaders.Add("x-api-key", key);
        var provider = new VedAstroProvider(new VedAstroClient(http), Options.Create(new AstrologyOptions()));

        var failures = new List<string>();
        foreach (var g in golden)
        {
            var input = new BirthInput(g.Name, Gender.Other, g.BirthDate, g.BirthTime, "golden", g.Latitude, g.Longitude, g.TimeZoneId);
            var chart = (await provider.GetChartAsync(input, TestContext.Current.CancellationToken)).Result;
            failures.AddRange(Compare(g, chart).Select(f => $"{g.Name}: {f}"));
        }

        Assert.True(failures.Count == 0, string.Join(Environment.NewLine, failures));
    }

    internal static IEnumerable<string> Compare(GoldenChart g, ChartResult chart)
    {
        static string Deg(double d) => d.ToString("0.000", CultureInfo.InvariantCulture);

        if (chart.Lagna.Sign != g.Lagna.Sign || Math.Abs(chart.Lagna.DegreeInSign - g.Lagna.DegreeInSign) > LagnaTolerance)
        {
            yield return $"lagna expected {g.Lagna.Sign} {Deg(g.Lagna.DegreeInSign)}, got {chart.Lagna.Sign} {Deg(chart.Lagna.DegreeInSign)}";
        }

        if ((chart.Lagna.Nakshatra, chart.Lagna.Pada) != (g.Lagna.Nakshatra, g.Lagna.Pada))
        {
            yield return $"lagna nakshatra expected {g.Lagna.Nakshatra}-{g.Lagna.Pada}, got {chart.Lagna.Nakshatra}-{chart.Lagna.Pada}";
        }

        var d9 = chart.Vargas.Single(v => v.Varga == Varga.D9);
        if (d9.Lagna != g.Lagna.Navamsa)
        {
            yield return $"D9 lagna expected {g.Lagna.Navamsa}, got {d9.Lagna}";
        }

        foreach (var expected in g.Planets)
        {
            var actual = chart.Planets.Single(p => p.Planet == expected.Planet);
            if (actual.Sign != expected.Sign || Math.Abs(actual.DegreeInSign - expected.DegreeInSign) > PlanetTolerance)
            {
                yield return $"{expected.Planet} expected {expected.Sign} {Deg(expected.DegreeInSign)}, got {actual.Sign} {Deg(actual.DegreeInSign)}";
            }

            if ((actual.Nakshatra, actual.Pada) != (expected.Nakshatra, expected.Pada))
            {
                yield return $"{expected.Planet} nakshatra expected {expected.Nakshatra}-{expected.Pada}, got {actual.Nakshatra}-{actual.Pada}";
            }

            if (actual.IsRetrograde != expected.IsRetrograde)
            {
                yield return $"{expected.Planet} retrograde expected {expected.IsRetrograde}, got {actual.IsRetrograde}";
            }

            var navamsa = d9.Planets.Single(p => p.Planet == expected.Planet).Sign;
            if (navamsa != expected.Navamsa)
            {
                yield return $"{expected.Planet} D9 expected {expected.Navamsa}, got {navamsa}";
            }
        }

        foreach (var expected in g.Mahadashas)
        {
            var actual = chart.Dasha.FirstOrDefault(d => d.Lord == expected.Lord && Math.Abs(DateOnly.FromDateTime(d.End.Date).DayNumber - expected.End.DayNumber) <= DashaDaysTolerance);
            if (actual is null)
            {
                var near = chart.Dasha.Where(d => d.Lord == expected.Lord).Select(d => DateOnly.FromDateTime(d.End.Date).ToString("O", CultureInfo.InvariantCulture));
                yield return $"{expected.Lord} mahadasha ending {expected.End:O} not found (VedAstro: {string.Join(", ", near)})";
            }
        }

        if ((chart.Manglik.MarsHouseFromLagna, chart.Manglik.MarsHouseFromMoon) != (g.MarsHouseFromLagna, g.MarsHouseFromMoon))
        {
            yield return $"Mars house from lagna/Moon expected {g.MarsHouseFromLagna}/{g.MarsHouseFromMoon}, got {chart.Manglik.MarsHouseFromLagna}/{chart.Manglik.MarsHouseFromMoon}";
        }
    }
}
