using JyotishKalash.Application.Horoscopes;
using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.UnitTests.Horoscopes;

public sealed class GocharaEngineTests
{
    private static readonly DateOnly Day = new(2026, 12, 10);
    private static readonly GocharaRules Rules = GocharaRules.Default;

    public static TheoryData<ZodiacSign, ZodiacSign> AllPairs()
    {
        var data = new TheoryData<ZodiacSign, ZodiacSign>();
        foreach (var rashi in Enum.GetValues<ZodiacSign>())
        {
            foreach (var sign in Enum.GetValues<ZodiacSign>())
            {
                data.Add(rashi, sign);
            }
        }

        return data;
    }

    [Theory]
    [MemberData(nameof(AllPairs))]
    public void House_from_moon_counts_forward_inclusively(ZodiacSign rashi, ZodiacSign sign)
    {
        // Count signs from the Rashi (house 1) forward until the graha's sign: an independent way to the same number.
        var expected = 1;
        for (var s = rashi; s != sign; s = (ZodiacSign)(((int)s + 1) % 12))
        {
            expected++;
        }

        Assert.Equal(expected, GocharaEngine.HouseFromMoon(rashi, sign));
    }

    [Fact]
    public void House_from_moon_anchors()
    {
        Assert.Equal(1, GocharaEngine.HouseFromMoon(ZodiacSign.Aries, ZodiacSign.Aries));
        Assert.Equal(8, GocharaEngine.HouseFromMoon(ZodiacSign.Aries, ZodiacSign.Scorpio));
        Assert.Equal(12, GocharaEngine.HouseFromMoon(ZodiacSign.Aries, ZodiacSign.Pisces));
        Assert.Equal(2, GocharaEngine.HouseFromMoon(ZodiacSign.Pisces, ZodiacSign.Aries));
        Assert.Equal(7, GocharaEngine.HouseFromMoon(ZodiacSign.Cancer, ZodiacSign.Capricorn));
    }

    [Theory]
    [InlineData(Planet.Sun, new[] { 3, 6, 10, 11 })]
    [InlineData(Planet.Moon, new[] { 1, 3, 6, 7, 10, 11 })]
    [InlineData(Planet.Mars, new[] { 3, 6, 11 })]
    [InlineData(Planet.Mercury, new[] { 2, 4, 6, 8, 10, 11 })]
    [InlineData(Planet.Jupiter, new[] { 2, 5, 7, 9, 11 })]
    [InlineData(Planet.Venus, new[] { 1, 2, 3, 4, 5, 8, 9, 11, 12 })]
    [InlineData(Planet.Saturn, new[] { 3, 6, 11 })]
    [InlineData(Planet.Rahu, new[] { 3, 6, 11 })]
    [InlineData(Planet.Ketu, new[] { 3, 6, 11 })]
    public void Shipped_table_has_the_classical_good_houses(Planet planet, int[] good)
    {
        for (var house = 1; house <= 12; house++)
        {
            var expected = good.Contains(house) ? TransitNature.Favourable : TransitNature.Challenging;
            Assert.Equal(expected, Rules.Nature(planet, house));
        }

        Assert.Equal("gochara-v1", Rules.Version);
    }

    [Fact]
    public void Neutral_override_softens_a_house()
    {
        var json = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Horoscopes", "gochara-rules.json"))
            .Replace("\"sun\": { \"favourable\": [3, 6, 10, 11], \"neutral\": [] }", "\"sun\": { \"favourable\": [3, 6, 10, 11], \"neutral\": [1] }", StringComparison.Ordinal);
        var rules = GocharaRules.Parse(json);

        Assert.Equal(TransitNature.Neutral, rules.Nature(Planet.Sun, 1));
        Assert.Equal(TransitNature.Challenging, rules.Nature(Planet.Sun, 2));
    }

    [Theory]
    [InlineData("""{ "version": "x", "grahas": {} }""")]
    [InlineData("""{ "version": "x", "grahas": { "sun": { "favourable": [13] } } }""")]
    public void Broken_table_is_refused(string json) => Assert.Throws<InvalidOperationException>(() => GocharaRules.Parse(json));

    [Theory]
    [InlineData(ZodiacSign.Aries, SaturnStatus.SadeSatiPhase1)] // Pisces is the 12th from Aries
    [InlineData(ZodiacSign.Pisces, SaturnStatus.SadeSatiPhase2)]
    [InlineData(ZodiacSign.Aquarius, SaturnStatus.SadeSatiPhase3)]
    [InlineData(ZodiacSign.Sagittarius, SaturnStatus.DhaiyaFourth)]
    [InlineData(ZodiacSign.Leo, SaturnStatus.DhaiyaEighth)]
    [InlineData(ZodiacSign.Taurus, null)]
    [InlineData(ZodiacSign.Gemini, null)]
    public void Saturn_in_pisces(ZodiacSign rashi, SaturnStatus? expected) =>
        Assert.Equal(expected, GocharaEngine.SaturnStatusFor(rashi, ZodiacSign.Pisces));

    [Theory]
    [InlineData(ZodiacSign.Aries, false, SaturnStatus.SadeSatiPhase1, SaturnStatus.SadeSatiPhase2)]
    [InlineData(ZodiacSign.Pisces, false, SaturnStatus.SadeSatiPhase2, SaturnStatus.SadeSatiPhase3)]
    [InlineData(ZodiacSign.Taurus, false, null, SaturnStatus.SadeSatiPhase1)]
    [InlineData(ZodiacSign.Aquarius, false, SaturnStatus.SadeSatiPhase3, null)]
    [InlineData(ZodiacSign.Capricorn, false, null, SaturnStatus.DhaiyaFourth)]
    [InlineData(ZodiacSign.Aries, true, SaturnStatus.SadeSatiPhase2, SaturnStatus.SadeSatiPhase1)]
    public void Saturn_sign_change_reports_sade_sati_start_and_end(ZodiacSign rashi, bool retrograde, SaturnStatus? before, SaturnStatus? after)
    {
        // Forward: Saturn enters Aries from Pisces. Retrograde: Saturn re-enters Pisces from Aries.
        var entered = retrograde ? ZodiacSign.Pisces : ZodiacSign.Aries;
        var sky = new SkyEvent(Day, default, SkyEventKind.SignChange, Planet.Saturn, entered, retrograde);

        var e = Assert.Single(GocharaEngine.ForRashi(rashi, [sky], Rules));

        Assert.Equal(before, e.SaturnStatusBefore);
        Assert.Equal(after, e.SaturnStatusAfter);
        Assert.Equal(GocharaEngine.HouseFromMoon(rashi, entered), e.House);
    }

    [Fact]
    public void Daily_fact_sheet_has_moon_house_transits_and_saturn_status()
    {
        var sky = SkyBuilder.Snapshot(Day); // Moon in Cancer, Saturn in Pisces
        var events = new[]
        {
            new SkyEvent(Day, default, SkyEventKind.SignChange, Planet.Mars, ZodiacSign.Capricorn),
            new SkyEvent(Day.AddDays(1), default, SkyEventKind.SignChange, Planet.Venus, ZodiacSign.Scorpio),
        };
        var panchang = new DayPanchang(DayOfWeek.Thursday, 6, Paksha.Krishna, Yoga.Shubha, Karana.Bava, true);

        var sheet = GocharaEngine.Daily(ZodiacSign.Aries, sky, events, panchang, Nakshatra.Pushya, Rules, "ref");

        Assert.Equal(4, sheet.MoonHouse); // Cancer from Aries
        Assert.Equal(Nakshatra.Pushya, sheet.MoonNakshatra);
        Assert.Equal(9, sheet.Transits.Count);
        var saturn = sheet.Transits.Single(t => t.Graha == Planet.Saturn);
        Assert.Equal(12, saturn.House);
        Assert.Equal(TransitNature.Challenging, saturn.Nature);
        var sun = sheet.Transits.Single(t => t.Graha == Planet.Sun); // Scorpio = 8th from Aries
        Assert.Equal(8, sun.House);
        Assert.Equal(SaturnStatus.SadeSatiPhase1, sheet.SaturnStatus);
        var mars = Assert.Single(sheet.Events);
        Assert.Equal(Planet.Mars, mars.Graha);
        Assert.Equal(10, mars.House);
        Assert.Equal(TransitNature.Challenging, mars.Nature);
        Assert.Empty(sheet.RetrogradeGrahas); // the nodes are not listed
        Assert.Equal(panchang, sheet.Panchang);
    }

    [Fact]
    public void Monthly_drops_moon_sign_changes_yearly_keeps_slow_grahas_and_eclipses()
    {
        var start = new DateOnly(2027, 1, 1);
        var events = new[]
        {
            new SkyEvent(start.AddDays(2), default, SkyEventKind.SignChange, Planet.Moon, ZodiacSign.Leo),
            new SkyEvent(start.AddDays(3), default, SkyEventKind.Amavasya, Planet.Moon, ZodiacSign.Sagittarius),
            new SkyEvent(start.AddDays(3), default, SkyEventKind.SolarEclipse, Planet.Moon, ZodiacSign.Sagittarius),
            new SkyEvent(start.AddDays(5), default, SkyEventKind.SignChange, Planet.Mars, ZodiacSign.Aquarius),
            new SkyEvent(start.AddDays(9), default, SkyEventKind.SignChange, Planet.Jupiter, ZodiacSign.Leo),
            new SkyEvent(start.AddDays(40), default, SkyEventKind.SignChange, Planet.Saturn, ZodiacSign.Aries),
        };
        var first = SkyBuilder.Snapshot(start);

        var monthly = GocharaEngine.Period(ZodiacSign.Taurus, HoroscopePeriod.Monthly, start, start.AddMonths(1).AddDays(-1), first, [first], events, Rules, "ref");
        var yearly = GocharaEngine.Period(ZodiacSign.Taurus, HoroscopePeriod.Yearly, start, start.AddYears(1).AddDays(-1), first, [first], events, Rules, "ref");

        Assert.Equal([SkyEventKind.Amavasya, SkyEventKind.SolarEclipse, SkyEventKind.SignChange, SkyEventKind.SignChange], monthly.Events.Select(e => e.Kind));
        Assert.DoesNotContain(monthly.Transits, t => t.Graha == Planet.Moon);
        Assert.Null(monthly.MoonHouse);
        Assert.Equal([Planet.Jupiter, Planet.Saturn, Planet.Rahu, Planet.Ketu], yearly.Transits.Select(t => t.Graha));
        Assert.Equal([SkyEventKind.SolarEclipse, SkyEventKind.SignChange, SkyEventKind.SignChange], yearly.Events.Select(e => e.Kind));
        var saturn = yearly.Events.Single(e => e.Graha == Planet.Saturn);
        Assert.Equal(SaturnStatus.SadeSatiPhase1, saturn.SaturnStatusAfter); // Aries is the 12th from Taurus
    }
}
