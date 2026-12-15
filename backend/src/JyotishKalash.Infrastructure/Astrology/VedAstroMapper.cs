using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.Infrastructure.Astrology;

/// <summary>
/// Maps VedAstro payloads (the value under <c>Payload.{Method}</c>) to our DTOs. Pure functions; tested against saved
/// responses in <c>tests/JyotishKalash.UnitTests/Astrology/Fixtures</c>.
/// </summary>
public static partial class VedAstroMapper
{
    private static readonly (Varga Varga, string Planet, string House)[] VargaFields =
    [
        (Varga.D1, "PlanetRasiD1Sign", "HouseRasiSign"),
        (Varga.D2, "PlanetHoraD2Signs", "HouseHoraD2Sign"),
        (Varga.D3, "PlanetDrekkanaD3Sign", "HouseDrekkanaD3Sign"),
        (Varga.D7, "PlanetSaptamshaD7Sign", "HouseSaptamshaD7Sign"),
        (Varga.D9, "PlanetNavamshaD9Sign", "HouseNavamshaD9Sign"),
        (Varga.D10, "PlanetDashamamshaD10Sign", "HouseDashamamshaD10Sign"),
        (Varga.D12, "PlanetDwadashamshaD12Sign", "HouseDwadashamshaD12Sign"),
    ];

    private static readonly string[] StdTimeFormats = ["HH:mm dd/MM/yyyy zzz", "HH:mm:ss dd/MM/yyyy zzz"];

    // ---------- Chart ----------

    public static ChartResult MapChart(
        IReadOnlyDictionary<Planet, JsonElement> planets,
        JsonElement house1,
        JsonElement dasaForLife,
        double? kujaScore,
        bool timeUnknown)
    {
        ArgumentNullException.ThrowIfNull(planets);

        var lagna = MapLagna(house1);
        var positions = Enum.GetValues<Planet>()
            .Select(p => MapPlanet(p, planets.TryGetValue(p, out var data) ? data : throw new FormatException($"Missing data for {p}."), lagna.Sign))
            .ToList();

        var houses = Enumerable.Range(1, 12).Select(n =>
        {
            var sign = Zodiac.SignOfHouse(lagna.Sign, n);
            return new HouseInfo(n, sign, Zodiac.LordOf(sign), positions.Where(p => p.Sign == sign).Select(p => p.Planet).ToList());
        }).ToList();

        var vargas = VargaFields.Select(f => new VargaChart(
            f.Varga,
            SignOf(house1, f.House),
            Enum.GetValues<Planet>().Select(p => new VargaPlacement(p, SignOf(planets[p], f.Planet))).ToList())).ToList();

        var moon = positions.Single(p => p.Planet == Planet.Moon);
        var mars = positions.Single(p => p.Planet == Planet.Mars);
        return new ChartResult(
            lagna,
            moon.Sign,
            moon.Nakshatra,
            moon.Pada,
            timeUnknown,
            positions,
            houses,
            vargas,
            MapDasha(dasaForLife),
            ManglikInfo.From(lagna.Sign, moon.Sign, mars.Sign, kujaScore));
    }

    public static LagnaInfo MapLagna(JsonElement house1)
    {
        var sign = SignOf(house1, "HouseRasiSign");
        var degree = Degrees(house1.GetProperty("HouseRasiSign").GetProperty("DegreesIn"));
        var (nakshatra, pada) = ParseConstellation(house1.GetProperty("HouseConstellation").GetString()!);
        return new LagnaInfo(sign, degree, ((int)sign * 30) + degree, nakshatra, pada);
    }

    public static PlanetPosition MapPlanet(Planet planet, JsonElement data, ZodiacSign lagna)
    {
        var sign = SignOf(data, "PlanetRasiD1Sign");
        var degree = Degrees(data.GetProperty("PlanetRasiD1Sign").GetProperty("DegreesIn"));
        var longitude = Degrees(data.GetProperty("PlanetNirayanaLongitude"));
        var (nakshatra, pada) = ParseConstellation(data.GetProperty("PlanetConstellation").GetString()!);

        // Retrograde = negative daily speed. VedAstro's IsPlanetRetrograde flag is "False" for the nodes and also for
        // planets a day before they station direct (golden set case-4: Saturn speed −0.00075°/day, flag False).
        var retrograde = planet is Planet.Rahu or Planet.Ketu
            || (data.TryGetProperty("PlanetSpeed", out var speed) && ParseNumber(speed) is { } perDay
                ? perDay < 0
                : Flag(data, "IsPlanetRetrograde"));
        return new PlanetPosition(
            planet,
            sign,
            degree,
            longitude,
            Zodiac.HouseFrom(lagna, sign),
            nakshatra,
            pada,
            Zodiac.LordOf(nakshatra),
            retrograde,
            Flag(data, "IsPlanetCombust"),
            MapDignity(data));
    }

    /// <summary>A graha for the horoscope sky snapshot (no lagna, so no house).</summary>
    public static Application.Horoscopes.SkyPlanet MapSkyPlanet(Planet planet, JsonElement data)
    {
        var position = MapPlanet(planet, data, ZodiacSign.Aries);
        var speed = data.TryGetProperty("PlanetSpeed", out var s) ? ParseNumber(s) : null;
        return new Application.Horoscopes.SkyPlanet(
            planet,
            position.Sign,
            position.DegreeInSign,
            position.Longitude,
            position.Nakshatra,
            position.Pada,
            position.IsRetrograde,
            position.IsCombust,
            speed);
    }

    public static Dignity MapDignity(JsonElement data)
    {
        if (Flag(data, "IsPlanetExalted"))
        {
            return Dignity.Exalted;
        }

        if (Flag(data, "IsPlanetDebilitated"))
        {
            return Dignity.Debilitated;
        }

        if (Flag(data, "IsPlanetInMoolatrikona"))
        {
            return Dignity.Moolatrikona;
        }

        // Observed values: OwnSign, Friendly, Neutral, Enemy. Unknown values fall back to neutral.
        var text = data.TryGetProperty("PlanetDignity", out var d) ? d.GetString() ?? string.Empty : string.Empty;
        return text switch
        {
            _ when text.Contains("Exalt", StringComparison.OrdinalIgnoreCase) => Dignity.Exalted,
            _ when text.Contains("Debilit", StringComparison.OrdinalIgnoreCase) => Dignity.Debilitated,
            _ when text.Contains("Moola", StringComparison.OrdinalIgnoreCase) => Dignity.Moolatrikona,
            _ when text.Contains("Own", StringComparison.OrdinalIgnoreCase) => Dignity.Own,
            _ when text.Contains("Enemy", StringComparison.OrdinalIgnoreCase) => Dignity.Enemy,
            _ when text.Contains("Friend", StringComparison.OrdinalIgnoreCase) => Dignity.Friend,
            _ => Flag(data, "IsPlanetInOwnSign") ? Dignity.Own : Dignity.Neutral,
        };
    }

    /// <summary>Builds the maha → antar → pratyantar tree from <c>DasaForLife.Periods</c> (Id/ParentId).</summary>
    public static IReadOnlyList<DashaPeriod> MapDasha(JsonElement dasaForLife)
    {
        var rows = dasaForLife.GetProperty("Periods").EnumerateArray().Select(p => new
        {
            Id = p.GetProperty("Id").GetInt32(),
            ParentId = p.GetProperty("ParentId").ValueKind == JsonValueKind.Null ? (int?)null : p.GetProperty("ParentId").GetInt32(),
            Level = p.GetProperty("Level").GetInt32(),
            Lord = VedAstroNames.Planet(p.GetProperty("Lord").GetProperty("Name").GetString()!),
            Start = DateTimeOffset.Parse(p.GetProperty("Start").GetString()!, CultureInfo.InvariantCulture),
            End = DateTimeOffset.Parse(p.GetProperty("End").GetString()!, CultureInfo.InvariantCulture),
        }).ToList();
        var children = rows.Where(r => r.ParentId is not null).ToLookup(r => r.ParentId!.Value);

        List<DashaPeriod> BuildLevel(int? parentId) =>
            (parentId is null ? rows.Where(r => r.ParentId is null) : children[parentId.Value])
                .OrderBy(r => r.Start)
                .Select(r => new DashaPeriod(r.Lord, r.Level, TrimToMinute(r.Start), TrimToMinute(r.End), BuildLevel(r.Id)))
                .ToList();

        return BuildLevel(null);
    }

    // ---------- Matching ----------

    /// <summary>A person for matching, from <c>AllPlanetData</c> of the Moon and of Mars.</summary>
    public static MatchPerson MapMatchPerson(string name, JsonElement moon, JsonElement mars, double? kujaScore)
    {
        var moonSign = SignOf(moon, "PlanetRasiD1Sign");
        var moonDegree = Degrees(moon.GetProperty("PlanetRasiD1Sign").GetProperty("DegreesIn"));
        var (nakshatra, pada) = ParseConstellation(moon.GetProperty("PlanetConstellation").GetString()!);

        var marsSign = SignOf(mars, "PlanetRasiD1Sign");
        var marsHouse = ParseHouse(mars.GetProperty("HousePlanetOccupiesBasedOnSign").GetString()!);
        var lagna = (ZodiacSign)(((int)marsSign - (marsHouse - 1) + 12) % 12);
        return new MatchPerson(name, moonSign, moonDegree, nakshatra, pada, ManglikInfo.From(lagna, moonSign, marsSign, kujaScore));
    }

    /// <summary>Male and female Kuja dosha scores from <c>MatchReport.PredictionList</c> ("Kuja Dosa").</summary>
    public static (double? Male, double? Female) KujaScores(JsonElement matchReport)
    {
        foreach (var item in matchReport.GetProperty("PredictionList").EnumerateArray())
        {
            if (item.GetProperty("Name").GetString() == "Kuja Dosa")
            {
                return (ParseNumber(item.GetProperty("MaleInfo")), ParseNumber(item.GetProperty("FemaleInfo")));
            }
        }

        return (null, null);
    }

    // ---------- Panchang ----------

    /// <summary>
    /// Panchang in our shape. <paramref name="sunrise"/>/<paramref name="sunset"/> are the visible times (see
    /// <see cref="PanchangMath.ApparentSunTimes"/>); Rahu Kaal, Yamaganda, Gulika, Abhijit and Choghadiya follow from them. The month comes
    /// from our own new-moon/sankranti rule because VedAstro's LunarMonth labels the wrong month of an Adhika pair.
    /// </summary>
    public static PanchangResult MapPanchang(
        DateOnly date,
        PlaceInput place,
        DateTimeOffset sunrise,
        DateTimeOffset sunset,
        DateTimeOffset nextSunrise,
        JsonElement table,
        DateTimeOffset? nakshatraEnd,
        DateTimeOffset? tithiEnd,
        (LunarMonth Month, bool IsAdhika) month)
    {
        ArgumentNullException.ThrowIfNull(place);

        var tithiNumber = TithiNumber(table.GetProperty("Tithi"));
        var paksha = tithiNumber <= 15 ? Paksha.Shukla : Paksha.Krishna;
        var (nakshatra, pada) = ParseConstellation(table.GetProperty("Nakshatra").GetString()!);
        // The Panchang day starts at this date's sunrise. VedAstro's Vara turns at the geometric sunrise (~4 min after the
        // visible one), so a table read just after visible sunrise can still give the previous day; use the date instead.
        var vara = date.DayOfWeek;

        return new PanchangResult(
            date,
            place.Latitude,
            place.Longitude,
            place.TimeZoneId,
            PanchangMath.TrimToMinute(sunrise),
            PanchangMath.TrimToMinute(sunset),
            vara,
            new TithiInfo(tithiNumber, paksha, tithiEnd),
            paksha,
            new PanchangNakshatra(nakshatra, pada, nakshatraEnd),
            VedAstroNames.Yoga(table.GetProperty("Yoga").GetProperty("Name").GetString()!),
            VedAstroNames.Karana(table.GetProperty("Karana").GetString()!),
            month.Month,
            month.IsAdhika,
            PanchangMath.RahuKaal(sunrise, sunset, vara),
            PanchangMath.Yamaganda(sunrise, sunset, vara),
            PanchangMath.Gulika(sunrise, sunset, vara),
            PanchangMath.Abhijit(sunrise, sunset, vara),
            PanchangMath.TrimToMinute(nextSunrise),
            PanchangMath.Choghadiya(sunrise, sunset, nextSunrise, vara));
    }

    /// <summary>Sidereal longitude and daily speed (degrees/day) from an AllPlanetData payload.</summary>
    public static (double Longitude, double Speed) LongitudeAndSpeed(JsonElement planetData) =>
        (Degrees(planetData.GetProperty("PlanetNirayanaLongitude")),
         ParseNumber(planetData.GetProperty("PlanetSpeed")) ?? throw new FormatException("PlanetSpeed missing."));

    public static DateTimeOffset ParseTimeOf(JsonElement time) => ParseTime(time);

    /// <summary>
    /// Sign stays of <paramref name="planet"/> from <c>PlanetSignBoundaries</c>:
    /// <c>{ "Transitions": [{ "Planet": "Saturn", "Sign": "Pisces", "Start": "16:17 29/03/2025 +00:00", "End": … }] }</c>.
    /// A stay cut by the requested range starts or ends at the range edge.
    /// </summary>
    public static IReadOnlyList<(ZodiacSign Sign, DateTimeOffset Start, DateTimeOffset End)> ParseSignBoundaries(JsonElement payload, Planet planet) =>
        payload.GetProperty("Transitions").EnumerateArray()
            .Where(t => t.GetProperty("Planet").GetString() == planet.ToString())
            .Select(t => (
                VedAstroNames.Sign(t.GetProperty("Sign").GetString()!),
                ParseStdTime(t.GetProperty("Start").GetString()!),
                ParseStdTime(t.GetProperty("End").GetString()!)))
            .OrderBy(t => t.Item2)
            .ToList();

    /// <summary>Tithi number 1–30 from a LunarDay object (<c>"Date": "24/30"</c>).</summary>
    public static int TithiNumber(JsonElement lunarDay)
    {
        var text = lunarDay.GetProperty("Date").GetString()!;
        var slash = text.IndexOf('/', StringComparison.Ordinal);
        return int.Parse(slash < 0 ? text : text[..slash], CultureInfo.InvariantCulture);
    }

    /// <summary>
    /// Moon constellation transitions from <c>GetConstellationTransitStartTime</c>, which VedAstro returns as text:
    /// <c>"(08:58 02/12/2026 +05:30, Uttara, Leo : 26° 41' 27), (…)"</c>.
    /// </summary>
    public static IReadOnlyList<(DateTimeOffset Time, Nakshatra Nakshatra)> ParseTransits(JsonElement transits)
    {
        var text = transits.ValueKind == JsonValueKind.String ? transits.GetString()! : transits.GetRawText();
        return TransitPattern().Matches(text)
            .Select(m => (ParseStdTime(m.Groups["time"].Value), VedAstroNames.Nakshatra(m.Groups["name"].Value)))
            .OrderBy(t => t.Item1)
            .ToList();
    }

    // ---------- Primitives ----------

    /// <summary>VedAstro <c>StdTime</c>, e.g. <c>"07:01 02/12/2026 +05:30"</c>.</summary>
    public static DateTimeOffset ParseStdTime(string text) =>
        DateTimeOffset.ParseExact(text.Trim(), StdTimeFormats, CultureInfo.InvariantCulture, DateTimeStyles.None);

    public static string FormatStdTime(DateTimeOffset time) =>
        time.ToString("HH:mm dd/MM/yyyy zzz", CultureInfo.InvariantCulture);

    /// <summary>"Jyesta - 2" → (Jyeshtha, 2).</summary>
    public static (Nakshatra Nakshatra, int Pada) ParseConstellation(string text)
    {
        var parts = text.Split('-', 2, StringSplitOptions.TrimEntries);
        var pada = parts.Length == 2 ? int.Parse(parts[1], CultureInfo.InvariantCulture) : 0;
        return pada is < 1 or > 4
            ? throw new FormatException($"Unexpected constellation '{text}'.")
            : (VedAstroNames.Nakshatra(parts[0]), pada);
    }

    public static double? ParseNumber(JsonElement value) => value.ValueKind switch
    {
        JsonValueKind.Number => value.GetDouble(),
        JsonValueKind.String when double.TryParse(value.GetString(), NumberStyles.Float, CultureInfo.InvariantCulture, out var d) => d,
        _ => null,
    };

    private static DateTimeOffset ParseTime(JsonElement time) => ParseStdTime(time.GetProperty("StdTime").GetString()!);

    private static ZodiacSign SignOf(JsonElement data, string property) =>
        VedAstroNames.Sign(data.GetProperty(property).GetProperty("Name").GetString()!);

    private static double Degrees(JsonElement angle) =>
        ParseNumber(angle.GetProperty("TotalDegrees")) ?? throw new FormatException("Angle without TotalDegrees.");

    private static bool Flag(JsonElement data, string property) =>
        data.TryGetProperty(property, out var v)
        && (v.ValueKind == JsonValueKind.True || (v.ValueKind == JsonValueKind.String && bool.TryParse(v.GetString(), out var b) && b));

    private static int ParseHouse(string text) =>
        text.StartsWith("House", StringComparison.Ordinal) && int.TryParse(text.AsSpan(5), CultureInfo.InvariantCulture, out var n) && n is >= 1 and <= 12
            ? n
            : throw new FormatException($"Unexpected house '{text}'.");

    private static DateTimeOffset TrimToMinute(DateTimeOffset t) =>
        new(t.Year, t.Month, t.Day, t.Hour, t.Minute, 0, t.Offset);

    [GeneratedRegex(@"\((?<time>\d{2}:\d{2}(?::\d{2})? \d{2}/\d{2}/\d{4} [+-]\d{2}:\d{2}),\s*(?<name>[A-Za-z]+)\s*,")]
    private static partial Regex TransitPattern();
}
