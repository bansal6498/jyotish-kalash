using System.Collections.Concurrent;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.IntegrationTests;

/// <summary>
/// Deterministic stand-in for VedAstro. Simulates an outage for a person named <see cref="DownName"/>, for latitude
/// <see cref="DownLatitude"/>, and for Panchang dates in <see cref="DownYear"/>.
/// </summary>
public sealed class FakeAstrologyProvider : IAstrologyProvider
{
    public const string DownName = "VEDASTRO-DOWN";
    public const double DownLatitude = 1.2345;
    public const int DownYear = 2001;

    private static readonly DateTimeOffset Birth = new(1990, 1, 1, 6, 0, 0, TimeSpan.FromMinutes(330));

    public ConcurrentDictionary<string, int> Calls { get; } = new();

    public string Name => "Fake";

    public AstrologySettings Settings { get; } = new("LAHIRI", "Mean", "VimshottariJanma", "TrueSiderealSolar", GunaMilan.TablesVersion);

    public Task<ProviderResult<ChartResult>> GetChartAsync(BirthInput input, CancellationToken cancellationToken)
    {
        Count(input.Name);
        Fail(input.Name == DownName || input.Latitude == DownLatitude);

        var planets = Enum.GetValues<Planet>()
            .Select(p => new PlanetPosition(p, (ZodiacSign)((int)p % 12), 10, ((int)p % 12 * 30) + 10, ((int)p % 12) + 1,
                Nakshatra.Ashwini, 1, Planet.Ketu, p is Planet.Rahu or Planet.Ketu, false, Dignity.Neutral))
            .ToList();
        var dasha = new List<DashaPeriod>
        {
            new(Planet.Ketu, 1, Birth, Birth.AddYears(7), [new DashaPeriod(Planet.Ketu, 2, Birth, Birth.AddYears(7), [])]),
        };
        var chart = new ChartResult(
            new LagnaInfo(ZodiacSign.Aries, 12.5, 12.5, Nakshatra.Ashwini, 4),
            ZodiacSign.Taurus, Nakshatra.Rohini, 2, input.BirthTime is null, planets,
            Enumerable.Range(1, 12).Select(n => new HouseInfo(n, (ZodiacSign)(n - 1), Zodiac.LordOf((ZodiacSign)(n - 1)), [])).ToList(),
            [new VargaChart(Varga.D1, ZodiacSign.Aries, planets.Select(p => new VargaPlacement(p.Planet, p.Sign)).ToList())],
            dasha,
            ManglikInfo.From(ZodiacSign.Aries, ZodiacSign.Taurus, ZodiacSign.Gemini, 10));
        return Task.FromResult(new ProviderResult<ChartResult>(chart, "{\"fake\":true}", Settings));
    }

    public Task<ProviderResult<MatchResult>> GetMatchAsync(BirthInput boy, BirthInput girl, CancellationToken cancellationToken)
    {
        Count("match");
        Fail(boy.Name == DownName || girl.Name == DownName);

        var none = ManglikInfo.From(ZodiacSign.Aries, ZodiacSign.Aries, ZodiacSign.Taurus, 0);
        var result = GunaMilan.Calculate(
            // Aries–Scorpio: 6/8 Bhakoot dosha, cancelled because both signs are ruled by Mars.
            new MatchPerson(boy.Name, ZodiacSign.Aries, 10, Nakshatra.Ashwini, 1, none),
            new MatchPerson(girl.Name, ZodiacSign.Scorpio, 15, Nakshatra.Anuradha, 2, none));
        return Task.FromResult(new ProviderResult<MatchResult>(result, "{}", Settings));
    }

    public Task<ProviderResult<PanchangResult>> GetPanchangAsync(DateOnly localDate, PlaceInput place, CancellationToken cancellationToken)
    {
        Count(place.Key);
        Fail(localDate.Year == DownYear || place.Latitude == DownLatitude);

        var ist = TimeSpan.FromMinutes(330);
        var day = new DateTimeOffset(localDate.ToDateTime(TimeOnly.MinValue), ist);
        TimeWindow W(int h1, int m1, int h2, int m2) => new(day.AddHours(h1).AddMinutes(m1), day.AddHours(h2).AddMinutes(m2));
        var result = new PanchangResult(localDate, place.Latitude, place.Longitude, place.TimeZoneId,
            day.AddHours(7).AddMinutes(1), day.AddHours(17).AddMinutes(19), localDate.DayOfWeek,
            new TithiInfo(24, Paksha.Krishna, day.AddHours(18)), Paksha.Krishna,
            new PanchangNakshatra(Nakshatra.PurvaPhalguni, 4, day.AddHours(8).AddMinutes(58)),
            Yoga.Vishkambha, Karana.Taitila, LunarMonth.Kartika, false,
            W(12, 10, 13, 27), W(8, 18, 9, 35), W(10, 52, 12, 10), W(11, 49, 12, 30),
            day.AddDays(1).AddHours(7).AddMinutes(2),
            PanchangMath.Choghadiya(day.AddHours(7).AddMinutes(1), day.AddHours(17).AddMinutes(19), day.AddDays(1).AddHours(7).AddMinutes(2), localDate.DayOfWeek));
        return Task.FromResult(new ProviderResult<PanchangResult>(result, "{}", Settings));
    }

    private void Count(string key) => Calls.AddOrUpdate(key, 1, (_, n) => n + 1);

    private static void Fail(bool down)
    {
        if (down)
        {
            throw new AstrologyProviderException("simulated outage");
        }
    }

    public int TransitCalls { get; private set; }

    /// <summary>Saturn in Aquarius from the range start, Pisces from 2025-03-29 16:17 UTC; one retrograde spell.</summary>
    public Task<ProviderResult<TransitTable>> GetTransitTableAsync(Planet planet, DateTimeOffset rangeStart, DateTimeOffset rangeEnd, CancellationToken cancellationToken)
    {
        TransitCalls++;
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

    /// <summary>Mean daily motion from an arbitrary epoch: deterministic, smooth, every graha changes sign now and then.</summary>
    public Task<ProviderResult<IReadOnlyList<Application.Horoscopes.SkyPlanet>>> GetSkyPositionsAsync(
        DateTimeOffset moment, double latitude, double longitude, CancellationToken cancellationToken)
    {
        Count("sky");
        Fail(moment.Year == DownYear);

        double[] start = [250, 10, 200, 240, 80, 280, 335, 340, 160];
        double[] speed = [0.9856, 13.176, 0.524, 1.383, 0.0831, 1.602, 0.0335, -0.0529, -0.0529];
        var days = (moment - new DateTimeOffset(2026, 1, 1, 0, 0, 0, TimeSpan.Zero)).TotalDays;
        IReadOnlyList<Application.Horoscopes.SkyPlanet> planets = Enum.GetValues<Planet>().Select(p =>
        {
            var lon = (((start[(int)p] + (speed[(int)p] * days)) % 360) + 360) % 360;
            var (nakshatra, pada) = Zodiac.NakshatraAt(lon);
            return new Application.Horoscopes.SkyPlanet(p, (ZodiacSign)(int)(lon / 30), lon % 30, lon, nakshatra, pada, speed[(int)p] < 0, false, speed[(int)p]);
        }).ToList();
        return Task.FromResult(new ProviderResult<IReadOnlyList<Application.Horoscopes.SkyPlanet>>(planets, "{}", Settings));
    }
}
