using System.Text.Json;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Infrastructure.Astrology;

/// <summary>
/// <see cref="IAstrologyProvider"/> backed by the VedAstro REST API (https://vedastro.org/API.html).
/// Calls are documented in docs/api/vedastro.md. Rahu/Ketu are VedAstro's mean nodes (not configurable there).
/// </summary>
public sealed class VedAstroProvider(VedAstroClient client, IOptions<AstrologyOptions> options) : IAstrologyProvider
{
    public const string ProviderName = "VedAstro";

    private const string DasaSystem = "VimshottariJanma";

    public string Name => ProviderName;

    public AstrologySettings Settings => new(
        options.Value.Ayanamsa,
        options.Value.NodeType,
        DasaSystem,
        options.Value.DasaYearConvention,
        GunaMilan.TablesVersion);

    public async Task<ProviderResult<ChartResult>> GetChartAsync(BirthInput input, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(input);

        var time = BirthTime(input);
        var planetTasks = Enum.GetValues<Planet>().ToDictionary(
            p => p,
            p => Call("AllPlanetData", new { PlanetName = new { Name = p.ToString() }, Time = time }, cancellationToken));
        var houseTask = Call("AllHouseData", new { HouseName = "House1", Time = time }, cancellationToken);
        var dasaTask = Call("DasaForLife", new
        {
            BirthTime = time,
            System = DasaSystem,
            Depth = 3,
            Options = new { YearConvention = options.Value.DasaYearConvention },
        }, cancellationToken);
        var kujaTask = Call("KujaDosaScore", new { BirthTime = time }, cancellationToken);

        await WhenAll([.. planetTasks.Values, houseTask, dasaTask, kujaTask]);

        var planets = planetTasks.ToDictionary(kv => kv.Key, kv => kv.Value.Result);
        var result = Map(() => VedAstroMapper.MapChart(
            planets, houseTask.Result, dasaTask.Result, VedAstroMapper.ParseNumber(kujaTask.Result), input.BirthTime is null));

        var raw = new Dictionary<string, JsonElement>
        {
            ["AllHouseData"] = houseTask.Result,
            ["DasaForLife"] = dasaTask.Result,
            ["KujaDosaScore"] = kujaTask.Result,
        };
        foreach (var (planet, data) in planets)
        {
            raw[$"AllPlanetData:{planet}"] = data;
        }

        return new ProviderResult<ChartResult>(result, AstroJson.Serialize(raw), Settings);
    }

    public async Task<ProviderResult<MatchResult>> GetMatchAsync(BirthInput boy, BirthInput girl, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(boy);
        ArgumentNullException.ThrowIfNull(girl);

        var boyTime = BirthTime(boy);
        var girlTime = BirthTime(girl);
        var boyMoon = Call("AllPlanetData", new { PlanetName = new { Name = "Moon" }, Time = boyTime }, cancellationToken);
        var boyMars = Call("AllPlanetData", new { PlanetName = new { Name = "Mars" }, Time = boyTime }, cancellationToken);
        var girlMoon = Call("AllPlanetData", new { PlanetName = new { Name = "Moon" }, Time = girlTime }, cancellationToken);
        var girlMars = Call("AllPlanetData", new { PlanetName = new { Name = "Mars" }, Time = girlTime }, cancellationToken);
        var report = Call("MatchReport", new { MaleBirthTime = boyTime, FemaleBirthTime = girlTime }, cancellationToken);

        await WhenAll([boyMoon, boyMars, girlMoon, girlMars, report]);

        var result = Map(() =>
        {
            var (maleKuja, femaleKuja) = VedAstroMapper.KujaScores(report.Result);
            return GunaMilan.Calculate(
                VedAstroMapper.MapMatchPerson(boy.Name, boyMoon.Result, boyMars.Result, maleKuja),
                VedAstroMapper.MapMatchPerson(girl.Name, girlMoon.Result, girlMars.Result, femaleKuja));
        });

        var raw = new Dictionary<string, JsonElement>
        {
            ["MatchReport"] = report.Result,
            ["Boy:AllPlanetData:Moon"] = boyMoon.Result,
            ["Boy:AllPlanetData:Mars"] = boyMars.Result,
            ["Girl:AllPlanetData:Moon"] = girlMoon.Result,
            ["Girl:AllPlanetData:Mars"] = girlMars.Result,
        };
        return new ProviderResult<MatchResult>(result, AstroJson.Serialize(raw), Settings);
    }

    public async Task<ProviderResult<PanchangResult>> GetPanchangAsync(DateOnly localDate, PlaceInput place, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(place);

        var zone = TimeZoneInfo.FindSystemTimeZoneById(place.TimeZoneId);
        var location = Location(place.Latitude, place.Longitude);
        object At(DateTimeOffset t) => new { StdTime = VedAstroMapper.FormatStdTime(t), Location = location };

        var noon = LocalTime(zone, localDate, new TimeOnly(12, 0));
        var sunriseTask = Call("SunriseTime", new { Time = At(noon) }, cancellationToken);
        var sunsetTask = Call("SunsetTime", new { Time = At(noon) }, cancellationToken);
        // The Vedic day (and the night Choghadiyas) runs to the next sunrise.
        var nextSunriseTask = Call("SunriseTime", new { Time = At(LocalTime(zone, localDate.AddDays(1), new TimeOnly(12, 0))) }, cancellationToken);
        await WhenAll([sunriseTask, sunsetTask, nextSunriseTask]);

        // VedAstro gives the Sun's centre on the horizon; Panchangs use the visible upper limb (~4–5 minutes apart).
        var geometricSunrise = Map(() => VedAstroMapper.ParseTimeOf(sunriseTask.Result));
        var (sunrise, sunset) = Map(() => PanchangMath.ApparentSunTimes(
            geometricSunrise, VedAstroMapper.ParseTimeOf(sunsetTask.Result), place.Latitude));
        // A day later the shift changes by seconds at most, so reuse today's.
        var nextSunrise = Map(() => VedAstroMapper.ParseTimeOf(nextSunriseTask.Result) - (geometricSunrise - sunrise));

        // Look 2 minutes after sunrise so the Vedic day has surely begun.
        var at = sunrise.AddMinutes(2);
        var tableTask = Call("PanchangaTable", new { InputTime = At(at) }, cancellationToken);
        var transitTask = Call("GetConstellationTransitStartTime", new
        {
            StartTime = At(at),
            EndTime = At(at.AddDays(2)),
            PlanetName = new { Name = "Moon" },
        }, cancellationToken);
        await WhenAll([tableTask]);

        var tithiAtSunrise = Map(() => VedAstroMapper.TithiNumber(tableTask.Result.GetProperty("Tithi")));
        var probes = 0;
        var tithiEndTask = ChangeFinder.FindFirstChangeAsync(at, at.AddHours(30), tithiAtSunrise, async t =>
        {
            Interlocked.Increment(ref probes);
            var lunarDay = await Call("LunarDay", new { Time = At(t) }, cancellationToken);
            return Map(() => VedAstroMapper.TithiNumber(lunarDay));
        });

        // The new moons around sunrise: tithi n has run for about n − ½ tithis (0.984 days each).
        const double tithiDays = 29.530589 / 30;
        var openingTask = NewMoonAsync(at.AddDays(-(tithiAtSunrise - 0.5) * tithiDays), location, cancellationToken);
        var closingTask = NewMoonAsync(at.AddDays((30 - tithiAtSunrise + 0.5) * tithiDays), location, cancellationToken);

        await WhenAll([transitTask, tithiEndTask, openingTask, closingTask]);

        var result = Map(() =>
        {
            var nakshatraEnd = VedAstroMapper.ParseTransits(transitTask.Result).Select(x => (DateTimeOffset?)x.Time).FirstOrDefault(x => x > at);
            return VedAstroMapper.MapPanchang(
                localDate, place, sunrise, sunset, nextSunrise, tableTask.Result, nakshatraEnd, tithiEndTask.Result,
                PanchangMath.AmantaMonth(openingTask.Result.SunLongitude, closingTask.Result.SunLongitude));
        });

        var raw = new Dictionary<string, object>
        {
            ["SunriseTime"] = sunriseTask.Result,
            ["SunsetTime"] = sunsetTask.Result,
            ["NextSunriseTime"] = nextSunriseTask.Result,
            ["PanchangaTable"] = tableTask.Result,
            ["GetConstellationTransitStartTime"] = transitTask.Result,
            ["LunarDayProbes"] = probes,
            ["OpeningNewMoon"] = new { openingTask.Result.Time, openingTask.Result.SunLongitude },
            ["ClosingNewMoon"] = new { closingTask.Result.Time, closingTask.Result.SunLongitude },
        };
        return new ProviderResult<PanchangResult>(result, AstroJson.Serialize(raw), Settings);
    }

    /// <summary>
    /// New moon nearest <paramref name="guess"/> (within ~1 day) by Newton steps on the Moon–Sun elongation, using VedAstro's
    /// sidereal longitudes and speeds (2 calls per step, usually 2–3 steps). Returns its time and the Sun's longitude then.
    /// </summary>
    private async Task<(DateTimeOffset Time, double SunLongitude)> NewMoonAsync(DateTimeOffset guess, object location, CancellationToken cancellationToken)
    {
        var t = guess;
        for (var step = 0; step < 5; step++)
        {
            var time = new { StdTime = VedAstroMapper.FormatStdTime(t), Location = location };
            var sunTask = Call("AllPlanetData", new { PlanetName = new { Name = "Sun" }, Time = time }, cancellationToken);
            var moonTask = Call("AllPlanetData", new { PlanetName = new { Name = "Moon" }, Time = time }, cancellationToken);
            await WhenAll([sunTask, moonTask]);
            var (sun, sunSpeed) = Map(() => VedAstroMapper.LongitudeAndSpeed(sunTask.Result));
            var (moon, moonSpeed) = Map(() => VedAstroMapper.LongitudeAndSpeed(moonTask.Result));

            var elongation = ((moon - sun) % 360 + 540) % 360 - 180; // −180..180, 0 at new moon
            var days = -elongation / (moonSpeed - sunSpeed);
            if (Math.Abs(days) < 2.0 / 1440)
            {
                return (t.AddDays(days), sun + (sunSpeed * days));
            }

            t = t.AddDays(days);
        }

        throw new AstrologyProviderException("New moon search did not converge.");
    }

    /// <summary>Local birth date/time with the zone's UTC offset on that date.</summary>
    public static object BirthTime(BirthInput input)
    {
        ArgumentNullException.ThrowIfNull(input);
        var zone = TimeZoneInfo.FindSystemTimeZoneById(input.TimeZoneId);
        var local = LocalTime(zone, input.BirthDate, input.EffectiveTime);
        return new { StdTime = VedAstroMapper.FormatStdTime(local), Location = Location(input.Latitude, input.Longitude) };
    }

    private static DateTimeOffset LocalTime(TimeZoneInfo zone, DateOnly date, TimeOnly time)
    {
        var local = date.ToDateTime(time, DateTimeKind.Unspecified);
        return new DateTimeOffset(local, zone.GetUtcOffset(local));
    }

    /// <summary>Only coordinates are sent; the place name is not shared with VedAstro.</summary>
    private static object Location(double latitude, double longitude) => new
    {
        Name = FormattableString.Invariant($"{latitude:0.0000},{longitude:0.0000}"),
        Longitude = Math.Round(longitude, 4),
        Latitude = Math.Round(latitude, 4),
    };

    private Task<JsonElement> Call(string method, object parameters, CancellationToken cancellationToken)
    {
        // Every VedAstro body carries the ayanamsa next to the method's own parameters.
        var body = JsonSerializer.SerializeToElement(parameters);
        var merged = new Dictionary<string, JsonElement> { ["Ayanamsa"] = JsonSerializer.SerializeToElement(options.Value.Ayanamsa) };
        foreach (var property in body.EnumerateObject())
        {
            merged[property.Name] = property.Value;
        }

        return client.CallAsync(method, merged, cancellationToken);
    }

    /// <summary>Awaits all calls; a failure surfaces as the first <see cref="AstrologyProviderException"/>.</summary>
    private static Task WhenAll(Task[] tasks) => Task.WhenAll(tasks);

    /// <summary>Unexpected response shapes become provider failures (so callers fall back to the cache).</summary>
    private static T Map<T>(Func<T> map)
    {
        try
        {
            return map();
        }
        catch (Exception ex) when (ex is FormatException or KeyNotFoundException or InvalidOperationException or JsonException or IndexOutOfRangeException)
        {
            throw new AstrologyProviderException("Unexpected VedAstro response: " + ex.Message, ex);
        }
    }
}
