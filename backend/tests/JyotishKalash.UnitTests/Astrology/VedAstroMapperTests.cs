using System.Text.Json;
using System.Text.RegularExpressions;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Infrastructure.Astrology;

namespace JyotishKalash.UnitTests.Astrology;

public sealed class VedAstroMapperTests
{
    private static ChartResult SampleChart() => VedAstroMapper.MapChart(
        Fixtures.Planets(),
        Fixtures.Payload("AllHouseData", "AllHouseData"),
        Fixtures.Payload("DasaForLife-depth2", "DasaForLife"),
        VedAstroMapper.ParseNumber(Fixtures.Payload("KujaDosaScore", "KujaDosaScore")),
        timeUnknown: false);

    [Fact]
    public void Chart_lagna_and_moon()
    {
        var chart = SampleChart();

        Assert.Equal(ZodiacSign.Capricorn, chart.Lagna.Sign);
        Assert.Equal(25.346, chart.Lagna.DegreeInSign, 3);
        Assert.Equal(295.346, chart.Lagna.Longitude, 3);
        Assert.Equal(Nakshatra.Dhanishta, chart.Lagna.Nakshatra);
        Assert.Equal(1, chart.Lagna.Pada);

        Assert.Equal(ZodiacSign.Aquarius, chart.MoonSign);
        Assert.Equal(Nakshatra.Shatabhisha, chart.MoonNakshatra);
        Assert.Equal(1, chart.MoonPada);
    }

    [Fact]
    public void Chart_planets()
    {
        var planets = SampleChart().Planets.ToDictionary(p => p.Planet);

        Assert.Equal(9, planets.Count);
        var sun = planets[Planet.Sun];
        Assert.Equal((ZodiacSign.Virgo, Nakshatra.Chitra, 2, 9, Dignity.Friend), (sun.Sign, sun.Nakshatra, sun.Pada, sun.House, sun.Dignity));
        Assert.Equal(Planet.Mars, sun.NakshatraLord);

        var mars = planets[Planet.Mars];
        Assert.Equal((ZodiacSign.Scorpio, Nakshatra.Jyeshtha, 1, 11, Dignity.Own), (mars.Sign, mars.Nakshatra, mars.Pada, mars.House, mars.Dignity));

        var rahu = planets[Planet.Rahu];
        var ketu = planets[Planet.Ketu];
        Assert.True(rahu.IsRetrograde);
        Assert.True(ketu.IsRetrograde);
        Assert.Equal(233.044, rahu.Longitude, 3);
        Assert.Equal(180, ((ketu.Longitude - rahu.Longitude) % 360 + 360) % 360, 1);
        Assert.Equal((ZodiacSign.Taurus, Nakshatra.Rohini, 4), (ketu.Sign, ketu.Nakshatra, ketu.Pada));
        Assert.Equal(Zodiac.NakshatraAt(rahu.Longitude), (rahu.Nakshatra, rahu.Pada));
    }

    [Fact]
    public void Chart_houses_are_whole_sign_from_lagna()
    {
        var chart = SampleChart();

        Assert.Equal(12, chart.Houses.Count);
        Assert.Equal(ZodiacSign.Capricorn, chart.Houses[0].Sign);
        Assert.Equal(Planet.Saturn, chart.Houses[0].Lord);
        Assert.Equal(ZodiacSign.Sagittarius, chart.Houses[11].Sign);
        Assert.Equal(9, chart.Houses.Sum(h => h.Planets.Count));
        Assert.Contains(Planet.Moon, chart.Houses[1].Planets);
    }

    [Fact]
    public void Chart_vargas()
    {
        var vargas = SampleChart().Vargas.ToDictionary(v => v.Varga);

        Assert.Equal([Varga.D1, Varga.D2, Varga.D3, Varga.D7, Varga.D9, Varga.D10, Varga.D12], vargas.Keys.ToArray());
        Assert.Equal(ZodiacSign.Leo, vargas[Varga.D9].Lagna);
        Assert.Equal(ZodiacSign.Capricorn, vargas[Varga.D9].Planets.Single(p => p.Planet == Planet.Rahu).Sign);
        Assert.Equal(ZodiacSign.Taurus, vargas[Varga.D10].Lagna);
        Assert.All(vargas.Values, v => Assert.Equal(9, v.Planets.Count));
    }

    [Fact]
    public void Chart_dasha_tree()
    {
        var dasha = SampleChart().Dasha;

        Assert.Equal(Planet.Rahu, dasha[0].Lord); // Moon in Shatabhisha (Rahu's nakshatra)
        Assert.Equal(new DateTimeOffset(1918, 10, 16, 14, 20, 0, TimeSpan.FromMinutes(330)), dasha[0].Start);
        Assert.All(dasha, d => Assert.Equal(1, d.Level));
        Assert.All(dasha.Zip(dasha.Skip(1)), pair => Assert.Equal(pair.First.End, pair.Second.Start));
        Assert.All(dasha.SelectMany(d => d.SubPeriods), a => Assert.Equal(2, a.Level));
        Assert.Equal(dasha[1].Start, dasha[1].SubPeriods[0].Start);
        Assert.Equal(9, dasha[1].SubPeriods.Count);
        Assert.Equal(dasha[1].Lord, dasha[1].SubPeriods[0].Lord);
    }

    [Fact]
    public void Chart_manglik()
    {
        var manglik = SampleChart().Manglik;

        // Mars in Scorpio: 11th from Capricorn lagna, 10th from the Aquarius Moon.
        Assert.False(manglik.IsManglik);
        Assert.Equal(11, manglik.MarsHouseFromLagna);
        Assert.Equal(10, manglik.MarsHouseFromMoon);
        Assert.Equal(60, manglik.ProviderScore);
    }

    [Fact]
    public void Match_person_from_moon_and_mars()
    {
        var person = VedAstroMapper.MapMatchPerson(
            "Sample", Fixtures.Payload("AllPlanetData-Moon", "AllPlanetData"), Fixtures.Payload("AllPlanetData-Mars", "AllPlanetData"), 60);

        Assert.Equal((ZodiacSign.Aquarius, Nakshatra.Shatabhisha, 1), (person.MoonSign, person.Nakshatra, person.Pada));
        Assert.Equal(11, person.Manglik.MarsHouseFromLagna);
        Assert.Equal(10, person.Manglik.MarsHouseFromMoon);
    }

    [Fact]
    public void Kuja_scores_from_match_report()
    {
        var (male, female) = VedAstroMapper.KujaScores(Fixtures.Payload("MatchReport", "MatchReport"));

        Assert.Equal(60, male);
        Assert.Equal(86.25, female);
    }

    [Fact]
    public void Panchang()
    {
        var place = new PlaceInput(28.6139, 77.209, "Asia/Kolkata");
        var tithiEnd = new DateTimeOffset(2026, 12, 2, 18, 40, 0, TimeSpan.FromMinutes(330));
        var transits = VedAstroMapper.ParseTransits(Fixtures.Payload("Transit", "GetConstellationTransitStartTime"));

        var ist = TimeSpan.FromMinutes(330);
        var p = VedAstroMapper.MapPanchang(
            new DateOnly(2026, 12, 2),
            place,
            new DateTimeOffset(2026, 12, 2, 7, 1, 0, ist),
            new DateTimeOffset(2026, 12, 2, 17, 19, 0, ist),
            new DateTimeOffset(2026, 12, 3, 7, 2, 0, ist),
            Fixtures.Payload("PanchangaTable", "PanchangaTable"),
            transits[0].Time,
            tithiEnd,
            (LunarMonth.Kartika, false));

        Assert.Equal(new DateTimeOffset(2026, 12, 2, 7, 1, 0, ist), p.Sunrise);
        Assert.Equal(new DateTimeOffset(2026, 12, 2, 17, 19, 0, ist), p.Sunset);
        Assert.Equal(24, p.Tithi.Number);
        Assert.Equal(Paksha.Krishna, p.Paksha);
        Assert.Equal(tithiEnd, p.Tithi.EndsAt);
        Assert.Equal((Nakshatra.PurvaPhalguni, 4), (p.Nakshatra.Nakshatra, p.Nakshatra.Pada));
        Assert.Equal(new DateTimeOffset(2026, 12, 2, 8, 58, 0, ist), p.Nakshatra.EndsAt);
        Assert.Equal(Yoga.Vishkambha, p.Yoga);
        Assert.Equal(Karana.Taitila, p.Karana);
        Assert.Equal(LunarMonth.Kartika, p.LunarMonth);
        Assert.False(p.IsAdhikaMonth);

        // The fixture table was taken at 06:00 (VedAstro's Vara still says Tuesday); the day comes from the date: Wednesday.
        // Rahu Kaal is the 5th eighth of 10 h 18 min (77.25 min each); times drop the seconds as drikpanchang prints them.
        Assert.Equal(DayOfWeek.Wednesday, p.Vara);
        Assert.Equal(new TimeWindow(new DateTimeOffset(2026, 12, 2, 12, 10, 0, ist), new DateTimeOffset(2026, 12, 2, 13, 27, 0, ist)), p.RahuKaal);

        // No Abhijit on Wednesdays.
        Assert.Null(p.Abhijit);

        // Choghadiya runs sunrise → next sunrise; Wednesday opens with Labh.
        Assert.Equal(new DateTimeOffset(2026, 12, 3, 7, 2, 0, ist), p.NextSunrise);
        Assert.Equal(16, p.Choghadiya.Count);
        Assert.Equal(new ChoghadiyaPeriod(Choghadiya.Labh, p.Sunrise, new DateTimeOffset(2026, 12, 2, 8, 18, 0, ist), false), p.Choghadiya[0]);
        Assert.Equal(p.NextSunrise, p.Choghadiya[15].End);
    }

    [Fact]
    public void Transits_parse_vedastro_text()
    {
        var transits = VedAstroMapper.ParseTransits(Fixtures.Payload("Transit", "GetConstellationTransitStartTime"));

        Assert.Equal(2, transits.Count);
        Assert.Equal(Nakshatra.UttaraPhalguni, transits[0].Nakshatra);
        Assert.Equal(Nakshatra.Hasta, transits[1].Nakshatra);
        Assert.Equal(new DateTimeOffset(2026, 12, 3, 9, 25, 0, TimeSpan.FromMinutes(330)), transits[1].Time);
    }

    [Theory]
    [InlineData("Jyesta - 2", Nakshatra.Jyeshtha, 2)]
    [InlineData("Pubba - 4", Nakshatra.PurvaPhalguni, 4)]
    [InlineData("Aswini - 1", Nakshatra.Ashwini, 1)]
    [InlineData("Revathi - 3", Nakshatra.Revati, 3)]
    public void Constellation_names(string text, Nakshatra nakshatra, int pada) =>
        Assert.Equal((nakshatra, pada), VedAstroMapper.ParseConstellation(text));

    [Fact]
    public void Unknown_names_are_format_errors() =>
        Assert.Throws<FormatException>(() => VedAstroMapper.ParseConstellation("Nowhere - 1"));

    [Fact]
    public void Std_time_round_trip()
    {
        var t = new DateTimeOffset(1994, 8, 17, 14, 35, 0, TimeSpan.FromMinutes(330));
        Assert.Equal("14:35 17/08/1994 +05:30", VedAstroMapper.FormatStdTime(t));
        Assert.Equal(t, VedAstroMapper.ParseStdTime("14:35 17/08/1994 +05:30"));
    }

    [Fact]
    public void Birth_time_uses_the_zone_offset_on_that_date()
    {
        var input = new BirthInput("x", Domain.Common.Gender.Male, new DateOnly(1990, 7, 1), new TimeOnly(9, 15), "London", 51.5, -0.12, "Europe/London");
        var json = System.Text.Json.JsonSerializer.SerializeToElement(VedAstroProvider.BirthTime(input));
        Assert.Equal("09:15 01/07/1990 +01:00", json.GetProperty("StdTime").GetString());
    }

    [Theory]
    [InlineData("-0.0007532236278607364", "False", true)] // just before station direct: VedAstro's flag is wrong
    [InlineData("0.0074", "True", false)]
    [InlineData("0.0888", "False", false)]
    public void Retrograde_follows_the_speed_sign(string speed, string flag, bool expected)
    {
        var json = Fixtures.Payload("AllPlanetData-Saturn", "AllPlanetData").GetRawText();
        json = Regex.Replace(json, "\"PlanetSpeed\":\\s*\"[^\"]*\"", $"\"PlanetSpeed\": \"{speed}\"");
        json = Regex.Replace(json, "\"IsPlanetRetrograde\":\\s*\"[^\"]*\"", $"\"IsPlanetRetrograde\": \"{flag}\"");
        using var doc = JsonDocument.Parse(json);

        var saturn = VedAstroMapper.MapPlanet(Planet.Saturn, doc.RootElement, ZodiacSign.Capricorn);

        Assert.Equal(expected, saturn.IsRetrograde);
    }
}
