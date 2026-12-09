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

    private const int BoundaryChunkYears = 25;

    /// <summary>Walk step VedAstro uses inside PlanetSignBoundaries; a re-entry shorter than this could be missed.</summary>
    private const int BoundaryPrecisionHours = 6;

    private const int TransitParallelCalls = 6;

    /// <summary>Tries per table call before the build gives up (it is retried hourly after that).</summary>
    private const int TransitCallAttempts = 6;

    private static readonly TimeSpan TransitRetryDelay = TimeSpan.FromSeconds(30);

    private static readonly TimeSpan StationStep = TimeSpan.FromDays(40);

    private static readonly TimeSpan StationTolerance = TimeSpan.FromHours(1);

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

    public async Task<ProviderResult<TransitTable>> GetTransitTableAsync(
        Planet planet,
        DateTimeOffset rangeStart,
        DateTimeOffset rangeEnd,
        CancellationToken cancellationToken)
    {
        ArgumentOutOfRangeException.ThrowIfLessThanOrEqual(rangeEnd, rangeStart);
        var from = rangeStart.ToUniversalTime();
        var to = rangeEnd.ToUniversalTime();
        var name = new { Name = planet.ToString() };

        // A few thousand calls in all; keep VedAstro at a steady load. A call that still fails after the
        // HTTP retries waits and tries again (past an open circuit), so one stall does not lose the whole build.
        using var gate = new SemaphoreSlim(TransitParallelCalls);
        async Task<JsonElement> Limited(string method, object parameters)
        {
            for (var attempt = 1; ; attempt++)
            {
                await gate.WaitAsync(cancellationToken);
                try
                {
                    return await Call(method, parameters, cancellationToken);
                }
                catch (AstrologyProviderException) when (attempt < TransitCallAttempts)
                {
                    // Retried below, after the gate is released.
                }
                finally
                {
                    gate.Release();
                }

                await Task.Delay(TransitRetryDelay * attempt, cancellationToken);
            }
        }

        // Sign changes: VedAstro walks each chunk and returns every stay to the minute, retrograde re-entries included.
        var chunks = new List<(DateTimeOffset Start, DateTimeOffset End)>();
        for (var chunk = from; chunk < to; chunk = chunk.AddYears(BoundaryChunkYears))
        {
            var chunkEnd = chunk.AddYears(BoundaryChunkYears);
            chunks.Add((chunk, chunkEnd < to ? chunkEnd : to));
        }

        // One chunk at a time: VedAstro answers each in ~2 s but times out when several run at once.
        var boundaries = new List<JsonElement>(chunks.Count);
        foreach (var c in chunks)
        {
            boundaries.Add(await Limited("PlanetSignBoundaries", new
            {
                StartTime = UtcTime(c.Start),
                EndTime = UtcTime(c.End),
                Planets = new[] { name },
                PrecisionHours = BoundaryPrecisionHours,
            }));
        }

        var stays = Map(() => boundaries.SelectMany(b => VedAstroMapper.ParseSignBoundaries(b, planet)).ToList());
        var (startSign, ingresses) = Map(() => TransitTable.IngressesFrom(stays.Select(s => (s.Sign, s.Start))));

        // Stations: where the daily speed changes sign.
        var search = await StationFinder.FindAsync(from, to, StationStep, StationTolerance, async t =>
        {
            var speed = await Limited("PlanetSpeed", new { PlanetName = name, Time = UtcTime(t) });
            return Map(() => VedAstroMapper.ParseNumber(speed) ?? throw new FormatException("PlanetSpeed missing."));
        });

        var table = new TransitTable(planet, from, to, startSign, search.StartRetrograde, ingresses, search.Stations);
        var raw = new Dictionary<string, object>
        {
            ["PlanetSignBoundaries"] = boundaries,
            ["PlanetSpeedProbes"] = search.Probes.Select(p => new { p.Time, p.Speed }),
        };
        return new ProviderResult<TransitTable>(table, AstroJson.Serialize(raw), Settings);
    }

    public async Task<ProviderResult<IReadOnlyList<Application.Horoscopes.SkyPlanet>>> GetSkyPositionsAsync(
        DateTimeOffset moment,
        double latitude,
        double longitude,
        CancellationToken cancellationToken)
    {
        // One AllPlanetData call per graha (9 calls); the same call the Kundli uses, so mapping and retrograde rules match.
        var time = new { StdTime = VedAstroMapper.FormatStdTime(moment), Location = Location(latitude, longitude) };
        var tasks = Enum.GetValues<Planet>().ToDictionary(
            p => p,
            p => Call("AllPlanetData", new { PlanetName = new { Name = p.ToString() }, Time = time }, cancellationToken));
        await WhenAll([.. tasks.Values]);

        var planets = Map(() => (IReadOnlyList<Application.Horoscopes.SkyPlanet>)tasks
            .Select(kv => VedAstroMapper.MapSkyPlanet(kv.Key, kv.Value.Result))
            .ToList());
        var raw = tasks.ToDictionary(kv => $"AllPlanetData:{kv.Key}", kv => kv.Value.Result);
        return new ProviderResult<IReadOnlyList<Application.Horoscopes.SkyPlanet>>(planets, AstroJson.Serialize(raw), Settings);
    }

    /// <summary>A UTC moment for calls whose result doesn't depend on the place (geocentric positions).</summary>
    private static object UtcTime(DateTimeOffset time) =>
        new { StdTime = VedAstroMapper.FormatStdTime(time.ToUniversalTime()), Location = Location(0, 0) };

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

    /// <summary>
    /// A wall-clock time in <paramref name="zone"/> with the offset in force then. Daylight-saving edges, which
    /// Indian time never had but much of the world does:
    /// <list type="bullet">
    /// <item>Skipped (clocks jumped forward past it): read with the offset from before the jump, as the clock
    /// that was not yet moved would show it; the instant falls just after the jump.</item>
    /// <item>Repeated (clocks fell back over it): the first pass, still on daylight time.</item>
    /// </list>
    /// </summary>
    public static DateTimeOffset LocalTime(TimeZoneInfo zone, DateOnly date, TimeOnly time)
    {
        ArgumentNullException.ThrowIfNull(zone);
        var local = date.ToDateTime(time, DateTimeKind.Unspecified);
        if (zone.IsInvalidTime(local))
        {
            // Zones never change offset twice within a day, so a day earlier has the offset from before the jump.
            return new DateTimeOffset(local, zone.GetUtcOffset(local.AddDays(-1)));
        }

        if (zone.IsAmbiguousTime(local))
        {
            return new DateTimeOffset(local, zone.GetAmbiguousTimeOffsets(local).Max());
        }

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
