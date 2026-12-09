using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.Application.Horoscopes;

/// <summary>
/// Finds sign changes, stations, Amavasya, Purnima and eclipses between consecutive sky snapshots (pure, no provider).
/// Moments are linear interpolations between the two snapshots, so a daily pair dates an event to within hours and the
/// date is the local date of that moment.
/// </summary>
public static class SkyEventDetector
{
    /// <summary>A new moon within this distance (degrees) of a node is treated as a solar eclipse.</summary>
    public const double SolarEclipseLimit = 17.0;

    /// <summary>A full moon within this distance (degrees) of a node is treated as a lunar eclipse.</summary>
    public const double LunarEclipseLimit = 11.5;

    /// <summary>Events between each consecutive pair of <paramref name="snapshots"/> (any order; sorted by date here).</summary>
    /// <param name="snapshots">Snapshots, at least two to find anything.</param>
    /// <param name="zone">Zone the event dates are in.</param>
    /// <param name="grahas">Grahas whose sign changes and stations are wanted; null = all.</param>
    /// <param name="lunations">Include Amavasya, Purnima and eclipses.</param>
    public static IReadOnlyList<SkyEvent> Detect(
        IEnumerable<SkySnapshot> snapshots,
        TimeZoneInfo zone,
        IReadOnlySet<Planet>? grahas = null,
        bool lunations = true)
    {
        ArgumentNullException.ThrowIfNull(snapshots);
        ArgumentNullException.ThrowIfNull(zone);
        var ordered = snapshots.OrderBy(s => s.Moment).ToList();
        var events = new List<SkyEvent>();
        for (var i = 1; i < ordered.Count; i++)
        {
            events.AddRange(Between(ordered[i - 1], ordered[i], zone, grahas, lunations));
        }

        return events.OrderBy(e => e.Moment).ThenBy(e => e.Kind).ToList();
    }

    /// <summary>Events between two snapshots.</summary>
    public static IEnumerable<SkyEvent> Between(SkySnapshot a, SkySnapshot b, TimeZoneInfo zone, IReadOnlySet<Planet>? grahas = null, bool lunations = true)
    {
        ArgumentNullException.ThrowIfNull(a);
        ArgumentNullException.ThrowIfNull(b);
        ArgumentNullException.ThrowIfNull(zone);

        foreach (var pa in a.Planets)
        {
            if (grahas is not null && !grahas.Contains(pa.Planet))
            {
                continue;
            }

            var pb = b[pa.Planet];
            if (pa.Sign != pb.Sign && Ingress(pa, pb) is { } fraction)
            {
                var kind = pa.Planet == Planet.Sun ? SkyEventKind.Sankranti : SkyEventKind.SignChange;
                yield return Event(a, b, fraction, zone, kind, pa.Planet, pb.Sign) with { Retrograde = Arc(pa.Longitude, pb.Longitude) < 0 };
            }

            // The nodes are always retrograde (mean node), so they never station.
            if (pa.Planet is not (Planet.Rahu or Planet.Ketu or Planet.Sun or Planet.Moon) && pa.IsRetrograde != pb.IsRetrograde)
            {
                var at = pa.Speed is { } sa && pb.Speed is { } sb && sa != sb ? Math.Clamp(sa / (sa - sb), 0, 1) : 0.5;
                var sign = Sign(Longitude(pa, pb, at));
                yield return Event(a, b, at, zone, pb.IsRetrograde ? SkyEventKind.RetrogradeStart : SkyEventKind.DirectStart, pa.Planet, sign);
            }
        }

        if (!lunations)
        {
            yield break;
        }

        foreach (var e in Lunations(a, b, zone))
        {
            yield return e;
        }
    }

    /// <summary>Signed shortest arc from <paramref name="from"/> to <paramref name="to"/>, in (−180, 180].</summary>
    public static double Arc(double from, double to)
    {
        var d = (((to - from) % 360) + 360) % 360;
        return d > 180 ? d - 360 : d;
    }

    /// <summary>Angular distance 0–180.</summary>
    public static double Distance(double x, double y) => Math.Abs(Arc(x, y));

    private static IEnumerable<SkyEvent> Lunations(SkySnapshot a, SkySnapshot b, TimeZoneInfo zone)
    {
        var sunA = a[Planet.Sun].Longitude;
        var sunB = b[Planet.Sun].Longitude;
        var moonA = a[Planet.Moon].Longitude;
        var moonB = b[Planet.Moon].Longitude;

        // Elongation grows ~12°/day; across a week (yearly sampling) ~85°, so the arc is never ambiguous.
        var startElongation = Normalize(moonA - sunA);
        var delta = Arc(startElongation, Normalize(moonB - sunB));
        if (delta <= 0)
        {
            // The elongation always grows; a short arc backwards means it went more than half way round.
            delta += 360;
        }

        foreach (var (target, isNew) in new[] { (360.0, true), (180.0, false), (720.0, true), (540.0, false) })
        {
            if (startElongation < target && startElongation + delta >= target)
            {
                var fraction = (target - startElongation) / delta;
                var sun = Longitude(sunA, sunB, fraction);
                var moonSign = Sign(Longitude(sunA, sunB, fraction) + (isNew ? 0 : 180));
                var rahu = Longitude(a[Planet.Rahu].Longitude, b[Planet.Rahu].Longitude, fraction);
                yield return Event(a, b, fraction, zone, isNew ? SkyEventKind.Amavasya : SkyEventKind.Purnima, Planet.Moon, moonSign);

                // At a full moon the Moon is opposite the Sun, so the Sun's distance from the nearer node serves both kinds
                // (and the Sun's position interpolates far better than the Moon's over sparse samples).
                var nodeDistance = Math.Min(Distance(sun, rahu), Distance(sun, rahu + 180));
                if (nodeDistance < (isNew ? SolarEclipseLimit : LunarEclipseLimit))
                {
                    yield return Event(a, b, fraction, zone, isNew ? SkyEventKind.SolarEclipse : SkyEventKind.LunarEclipse, Planet.Moon, moonSign);
                }
            }
        }
    }

    /// <summary>Fraction of the way from a to b where the graha crosses into b's sign, or null if it did not cross.</summary>
    private static double? Ingress(SkyPlanet a, SkyPlanet b)
    {
        var delta = Arc(a.Longitude, b.Longitude);
        if (delta == 0)
        {
            return null;
        }

        var start = a.Longitude;
        var boundary = delta > 0 ? (Math.Floor(start / 30) * 30) + 30 : Math.Floor(start / 30) * 30;
        var fraction = (boundary - start) / delta;
        return fraction is >= 0 and <= 1 ? fraction : 0.5;
    }

    private static double Longitude(SkyPlanet a, SkyPlanet b, double fraction) => Longitude(a.Longitude, b.Longitude, fraction);

    private static double Longitude(double a, double b, double fraction) => Normalize(a + (Arc(a, b) * fraction));

    private static double Normalize(double longitude) => ((longitude % 360) + 360) % 360;

    private static ZodiacSign Sign(double longitude) => (ZodiacSign)((int)(Normalize(longitude) / 30) % 12);

    private static SkyEvent Event(SkySnapshot a, SkySnapshot b, double fraction, TimeZoneInfo zone, SkyEventKind kind, Planet graha, ZodiacSign sign)
    {
        var moment = a.Moment + ((b.Moment - a.Moment) * fraction);
        var local = TimeZoneInfo.ConvertTime(moment, zone);
        return new SkyEvent(DateOnly.FromDateTime(local.DateTime), moment, kind, graha, sign);
    }
}
