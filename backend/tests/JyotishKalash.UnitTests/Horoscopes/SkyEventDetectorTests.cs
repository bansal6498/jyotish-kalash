using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Horoscopes;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.UnitTests.Astrology;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace JyotishKalash.UnitTests.Horoscopes;

public sealed class SkyEventDetectorTests
{
    private static readonly DateOnly Day = new(2026, 12, 10);
    private static readonly TimeZoneInfo Ist = TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata");

    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;

    [Theory]
    [InlineData(29.5, 30.3, 0)] // 62.5% of the way: 21:00 the same day
    [InlineData(29.9, 30.1, 0)] // half way: 18:00 the same day
    [InlineData(29.95, 30.0001, 1)] // 99.8% of the way: just before 06:00 the next day
    public void Sign_change_is_dated_by_interpolation(double from, double to, int expectedDayOffset)
    {
        var a = SkyBuilder.Snapshot(Day, (Planet.Mars, from));
        var b = SkyBuilder.Snapshot(Day.AddDays(1), (Planet.Mars, to));

        var e = Assert.Single(SkyEventDetector.Between(a, b, Ist, new HashSet<Planet> { Planet.Mars }, lunations: false));

        Assert.Equal(SkyEventKind.SignChange, e.Kind);
        Assert.Equal(ZodiacSign.Taurus, e.Sign);
        Assert.False(e.Retrograde);
        Assert.Equal(Day.AddDays(expectedDayOffset), e.Date);
    }

    [Fact]
    public void Crossing_after_midnight_is_the_next_day()
    {
        // 06:00 → 06:00 next day; crossing at 90% = 03:36 next day.
        var a = SkyBuilder.Snapshot(Day, (Planet.Venus, 59.1));
        var b = SkyBuilder.Snapshot(Day.AddDays(1), (Planet.Venus, 60.1));

        var e = Assert.Single(SkyEventDetector.Between(a, b, Ist, new HashSet<Planet> { Planet.Venus }, lunations: false));

        Assert.Equal(Day.AddDays(1), e.Date);
        Assert.Equal(ZodiacSign.Gemini, e.Sign);
    }

    [Fact]
    public void Sun_entering_a_sign_is_sankranti_and_retrograde_reentry_is_flagged()
    {
        var a = SkyBuilder.Snapshot(Day, (Planet.Sun, 239.5), (Planet.Saturn, 0.01));
        var b = SkyBuilder.Snapshot(Day.AddDays(1), (Planet.Sun, 240.5), (Planet.Saturn, 359.98));

        var events = SkyEventDetector.Between(a, b, Ist, lunations: false).ToList();

        var sun = events.Single(e => e.Graha == Planet.Sun);
        Assert.Equal(SkyEventKind.Sankranti, sun.Kind);
        Assert.Equal(ZodiacSign.Sagittarius, sun.Sign);
        var saturn = events.Single(e => e.Graha == Planet.Saturn);
        Assert.Equal(ZodiacSign.Pisces, saturn.Sign);
        Assert.True(saturn.Retrograde);
    }

    [Fact]
    public void Stations_come_from_the_retrograde_flag()
    {
        var a = new SkySnapshot(Day, Moment(Day), SkyBuilder.Planets(SkyBuilder.Default, new HashSet<Planet>()));
        var b = new SkySnapshot(Day.AddDays(1), Moment(Day.AddDays(1)), SkyBuilder.Planets(SkyBuilder.Default, new HashSet<Planet> { Planet.Mercury }));
        var c = new SkySnapshot(Day.AddDays(2), Moment(Day.AddDays(2)), SkyBuilder.Planets(SkyBuilder.Default, new HashSet<Planet>()));

        var events = SkyEventDetector.Detect([c, a, b], Ist, lunations: false);

        Assert.Equal([SkyEventKind.RetrogradeStart, SkyEventKind.DirectStart], events.Select(e => e.Kind));
        Assert.All(events, e => Assert.Equal(Planet.Mercury, e.Graha));
        Assert.All(events, e => Assert.Equal(ZodiacSign.Scorpio, e.Sign));
    }

    [Theory]
    [InlineData(100)] // Rahu on the Sun: eclipse
    [InlineData(160)] // 60° away: none
    [InlineData(290)] // Ketu (110) 10° away: eclipse
    public void New_moon_is_amavasya_and_near_a_node_a_solar_eclipse(double rahu)
    {
        // Elongation 355° → 7°: new moon 5/12 of the way, 16:00 IST.
        var a = SkyBuilder.Snapshot(Day, (Planet.Sun, 100), (Planet.Moon, 95), (Planet.Rahu, rahu), (Planet.Ketu, rahu + 180));
        var b = SkyBuilder.Snapshot(Day.AddDays(1), (Planet.Sun, 101), (Planet.Moon, 108), (Planet.Rahu, rahu), (Planet.Ketu, rahu + 180));

        var events = SkyEventDetector.Between(a, b, Ist, new HashSet<Planet>()).ToList();

        var amavasya = events.Single(e => e.Kind == SkyEventKind.Amavasya);
        Assert.Equal(Day, amavasya.Date);
        Assert.Equal(ZodiacSign.Cancer, amavasya.Sign);
        Assert.Equal(new DateTimeOffset(2026, 12, 10, 16, 0, 0, TimeSpan.FromMinutes(330)), amavasya.Moment, TimeSpan.FromMinutes(1));
        var expectEclipse = SkyEventDetector.Distance(100.4, rahu) < SkyEventDetector.SolarEclipseLimit
            || SkyEventDetector.Distance(100.4, rahu + 180) < SkyEventDetector.SolarEclipseLimit;
        Assert.Equal(expectEclipse, events.Any(e => e.Kind == SkyEventKind.SolarEclipse));
        Assert.DoesNotContain(events, e => e.Kind is SkyEventKind.Purnima or SkyEventKind.LunarEclipse);
    }

    [Fact]
    public void Full_moon_is_purnima_and_lunar_eclipse_near_a_node()
    {
        var a = SkyBuilder.Snapshot(Day, (Planet.Sun, 100), (Planet.Moon, 275), (Planet.Rahu, 105), (Planet.Ketu, 285));
        var b = SkyBuilder.Snapshot(Day.AddDays(1), (Planet.Sun, 101), (Planet.Moon, 288), (Planet.Rahu, 105), (Planet.Ketu, 285));

        var events = SkyEventDetector.Between(a, b, Ist, new HashSet<Planet>()).ToList();

        Assert.Equal([SkyEventKind.Purnima, SkyEventKind.LunarEclipse], events.Select(e => e.Kind));
        Assert.All(events, e => Assert.Equal(ZodiacSign.Capricorn, e.Sign));
    }

    [Fact]
    public async Task Monthly_fact_sheets_use_every_day_and_date_the_events()
    {
        var (service, provider) = Service(LinearSky);
        var start = new DateOnly(2027, 1, 1);

        var sheets = await service.BuildAsync(HoroscopePeriod.Monthly, start, _ct);

        Assert.Equal(33, provider.SkyCalls); // 31 days + the day before and after
        Assert.Equal(12, sheets.Count);
        var sheet = sheets[(int)ZodiacSign.Aries];
        Assert.Equal(new DateOnly(2027, 1, 31), sheet.End);
        var saturn = sheet.Events.Single(e => e.Graha == Planet.Saturn && e.Kind == SkyEventKind.SignChange);
        Assert.Equal(Analytic(Saturn0, SaturnSpeed, 360), saturn.Date);
        Assert.Equal(SaturnStatus.SadeSatiPhase2, saturn.SaturnStatusAfter);
        Assert.Equal(SaturnStatus.SadeSatiPhase1, sheet.SaturnStatus);
        Assert.Contains(sheet.Events, e => e.Kind == SkyEventKind.Amavasya);
        Assert.Contains(sheet.Events, e => e.Kind == SkyEventKind.Purnima);
        Assert.DoesNotContain(sheet.Events, e => e.Kind == SkyEventKind.SignChange && e.Graha == Planet.Moon);
    }

    [Fact]
    public async Task Yearly_samples_weekly_and_narrows_changes_to_the_day()
    {
        var (service, provider) = Service(LinearSky);
        var start = new DateOnly(2027, 1, 1);

        var sheets = await service.BuildAsync(HoroscopePeriod.Yearly, start, _ct);

        Assert.InRange(provider.SkyCalls, 54, 160); // 54 weekly samples + a few weeks of daily lookups, not 365
        var events = sheets[0].Events;
        Assert.Equal(Analytic(Saturn0, SaturnSpeed, 360), events.Single(e => e.Graha == Planet.Saturn).Date);
        Assert.Equal(Analytic(Jupiter0, JupiterSpeed, 120), events.Single(e => e.Graha == Planet.Jupiter).Date);
        Assert.Equal(Analytic(Rahu0, NodeSpeed, 300), events.Single(e => e.Graha == Planet.Rahu).Date);
        Assert.DoesNotContain(events, e => e.Kind is SkyEventKind.Amavasya or SkyEventKind.Purnima or SkyEventKind.Sankranti);

        // Every eclipse found falls on a true new or full moon day and close to a node.
        var eclipses = events.Where(e => e.Kind is SkyEventKind.SolarEclipse or SkyEventKind.LunarEclipse).ToList();
        Assert.NotEmpty(eclipses);
        foreach (var e in eclipses)
        {
            var target = e.Kind == SkyEventKind.SolarEclipse ? 0 : 180;
            Assert.Contains(e.Date, SyzygyDates(target, 2027));
        }
    }

    // ---------- Linear sky: each graha moves at its mean speed from 2027-01-01 00:30 UTC (06:00 IST) ----------

    private const double Saturn0 = 359.0;
    private const double SaturnSpeed = 0.0335;
    private const double Jupiter0 = 115.0;
    private const double JupiterSpeed = 0.0831;
    private const double Rahu0 = 301.0;
    private const double NodeSpeed = -0.0529;
    private const double Sun0 = 256.0;
    private const double Moon0 = 200.0;
    private const double SunSpeed = 0.9856;
    private const double MoonSpeed = 13.176;

    private static readonly DateTimeOffset Epoch = new(2027, 1, 1, 0, 30, 0, TimeSpan.Zero);

    private static IReadOnlyList<SkyPlanet> LinearSky(DateTimeOffset moment)
    {
        var days = (moment - Epoch).TotalDays;
        var lon = new Dictionary<Planet, double>
        {
            [Planet.Sun] = Sun0 + (SunSpeed * days),
            [Planet.Moon] = Moon0 + (MoonSpeed * days),
            [Planet.Mars] = 280 + (0.524 * days),
            [Planet.Mercury] = 250 + (1.2 * days),
            [Planet.Jupiter] = Jupiter0 + (JupiterSpeed * days),
            [Planet.Venus] = 300 + (1.2 * days),
            [Planet.Saturn] = Saturn0 + (SaturnSpeed * days),
            [Planet.Rahu] = Rahu0 + (NodeSpeed * days),
            [Planet.Ketu] = Rahu0 + 180 + (NodeSpeed * days),
        };
        return SkyBuilder.Planets(lon, new HashSet<Planet>());
    }

    /// <summary>IST date when a linearly moving graha reaches <paramref name="boundary"/>.</summary>
    private static DateOnly Analytic(double start, double speed, double boundary)
    {
        var moment = Epoch.AddDays((boundary - start) / speed);
        return DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(moment, Ist).DateTime);
    }

    private static IEnumerable<DateOnly> SyzygyDates(double elongation, int year)
    {
        var rate = MoonSpeed - SunSpeed;
        var e0 = Moon0 - Sun0;
        for (var k = -1; k < 16; k++)
        {
            var moment = Epoch.AddDays((elongation + (360 * k) - e0) / rate);
            if (moment.Year == year)
            {
                yield return DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(moment, Ist).DateTime);
            }
        }
    }

    private static (FactSheetService Service, FakeAstrologyProvider Provider) Service(Func<DateTimeOffset, IReadOnlyList<SkyPlanet>> model)
    {
        var clock = TestDb.Clock();
        var db = TestDb.Create(clock);
        var provider = new FakeAstrologyProvider { SkyModel = model };
        var options = Options.Create(new HoroscopeOptions());
        var sky = new SkyDataService(db, provider, clock, options, NullLogger<SkyDataService>.Instance);
        var panchang = new PanchangService(db, provider, clock, Options.Create(new AstrologyOptions()), new PanchangMissGate(), NullLogger<PanchangService>.Instance);
        return (new FactSheetService(sky, panchang, provider, options, NullLogger<FactSheetService>.Instance), provider);
    }

    private static DateTimeOffset Moment(DateOnly date) => new(date.ToDateTime(new TimeOnly(0, 30)), TimeSpan.Zero);
}
