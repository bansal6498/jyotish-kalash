using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.Application.Horoscopes;

/// <summary>
/// Gochara: per-Rashi transit facts from sky snapshots and events. Pure code, no provider calls. Houses are counted from
/// the Moon sign: <c>house = ((planetSign − rashi + 12) mod 12) + 1</c> with Mesha = 1 … Meena = 12.
/// </summary>
public static class GocharaEngine
{
    /// <summary>All 12 Rashis, Mesha (Aries) to Meena (Pisces).</summary>
    public static readonly IReadOnlyList<ZodiacSign> Rashis = Enum.GetValues<ZodiacSign>();

    /// <summary>Grahas followed through a year: the slow ones that set the tone of a whole year.</summary>
    public static readonly IReadOnlySet<Planet> YearlyGrahas = new HashSet<Planet> { Planet.Jupiter, Planet.Saturn, Planet.Rahu, Planet.Ketu };

    /// <summary>House of a graha in <paramref name="planetSign"/> from <paramref name="rashi"/> (1–12).</summary>
    public static int HouseFromMoon(ZodiacSign rashi, ZodiacSign planetSign) => Zodiac.HouseFrom(rashi, planetSign);

    /// <summary>Sade Sati phase or Dhaiya for Saturn in <paramref name="saturnSign"/>; null when neither applies.</summary>
    public static SaturnStatus? SaturnStatusFor(ZodiacSign rashi, ZodiacSign saturnSign) => HouseFromMoon(rashi, saturnSign) switch
    {
        12 => SaturnStatus.SadeSatiPhase1,
        1 => SaturnStatus.SadeSatiPhase2,
        2 => SaturnStatus.SadeSatiPhase3,
        4 => SaturnStatus.DhaiyaFourth,
        8 => SaturnStatus.DhaiyaEighth,
        _ => null,
    };

    /// <summary>Transits of the given grahas from <paramref name="rashi"/>.</summary>
    public static IReadOnlyList<TransitFact> Transits(ZodiacSign rashi, SkySnapshot sky, GocharaRules rules, bool includeMoon = true)
    {
        ArgumentNullException.ThrowIfNull(sky);
        ArgumentNullException.ThrowIfNull(rules);
        return sky.Planets
            .Where(p => includeMoon || p.Planet != Planet.Moon)
            .OrderBy(p => p.Planet)
            .Select(p =>
            {
                var house = HouseFromMoon(rashi, p.Sign);
                return new TransitFact(p.Planet, p.Sign, Math.Round(p.DegreeInSign, 1), p.Nakshatra, p.Pada, house, rules.Nature(p.Planet, house), p.IsRetrograde, p.IsCombust);
            })
            .ToList();
    }

    /// <summary>Sky events as seen from <paramref name="rashi"/>; Saturn sign changes carry the Sade Sati / Dhaiya change.</summary>
    public static IReadOnlyList<RashiEvent> ForRashi(ZodiacSign rashi, IEnumerable<SkyEvent> events, GocharaRules rules)
    {
        ArgumentNullException.ThrowIfNull(events);
        ArgumentNullException.ThrowIfNull(rules);
        return events.Select(e =>
        {
            var house = HouseFromMoon(rashi, e.Sign);
            TransitNature? nature = e.Kind is SkyEventKind.SignChange or SkyEventKind.Sankranti or SkyEventKind.RetrogradeStart or SkyEventKind.DirectStart
                ? rules.Nature(e.Graha, house)
                : null;
            SaturnStatus? before = null;
            SaturnStatus? after = null;
            if (e.Graha == Planet.Saturn && e.Kind == SkyEventKind.SignChange)
            {
                // A sign change is to the next sign, or to the previous one when retrograde.
                var forward = SaturnStatusFor(rashi, (ZodiacSign)(((int)e.Sign + 11) % 12));
                var backward = SaturnStatusFor(rashi, (ZodiacSign)(((int)e.Sign + 1) % 12));
                after = SaturnStatusFor(rashi, e.Sign);
                before = e.Retrograde ? backward : forward;
            }

            return new RashiEvent(e.Date, e.Kind, e.Graha, e.Sign, house, nature, before, after);
        }).ToList();
    }

    /// <summary>Daily fact sheet.</summary>
    /// <param name="rashi">Moon sign.</param>
    /// <param name="sky">The day's snapshot.</param>
    /// <param name="dayEvents">Sky events dated this day.</param>
    /// <param name="panchang">The day's Panchang values.</param>
    /// <param name="moonNakshatra">Moon nakshatra at sunrise (else from the snapshot).</param>
    /// <param name="rules">Gochara table.</param>
    /// <param name="referencePlace">Label of the reference place and time.</param>
    public static HoroscopeFactSheet Daily(
        ZodiacSign rashi,
        SkySnapshot sky,
        IEnumerable<SkyEvent> dayEvents,
        DayPanchang? panchang,
        Nakshatra? moonNakshatra,
        GocharaRules rules,
        string referencePlace)
    {
        ArgumentNullException.ThrowIfNull(sky);
        ArgumentNullException.ThrowIfNull(dayEvents);
        var transits = Transits(rashi, sky, rules);
        var events = ForRashi(rashi, dayEvents.Where(e => e.Date == sky.Date), rules);
        return new HoroscopeFactSheet(
            rashi,
            HoroscopePeriod.Daily,
            sky.Date,
            sky.Date,
            rules.Version,
            referencePlace,
            transits.First(t => t.Graha == Planet.Moon).House,
            moonNakshatra ?? sky[Planet.Moon].Nakshatra,
            panchang,
            transits,
            SaturnStatusFor(rashi, sky[Planet.Saturn].Sign),
            Retrograde([sky], events),
            sky.Planets.Where(p => p.IsCombust).Select(p => p.Planet).Order().ToList(),
            events);
    }

    /// <summary>Monthly or yearly fact sheet: positions on the first day and the dated events of the period.</summary>
    /// <param name="rashi">Moon sign.</param>
    /// <param name="period">Monthly or yearly.</param>
    /// <param name="start">First day.</param>
    /// <param name="end">Last day.</param>
    /// <param name="first">Snapshot of the first day.</param>
    /// <param name="periodSnapshots">All snapshots used in the period (for retrograde grahas).</param>
    /// <param name="events">Sky events of the period (others are ignored).</param>
    /// <param name="rules">Gochara table.</param>
    /// <param name="referencePlace">Label of the reference place and time.</param>
    public static HoroscopeFactSheet Period(
        ZodiacSign rashi,
        HoroscopePeriod period,
        DateOnly start,
        DateOnly end,
        SkySnapshot first,
        IEnumerable<SkySnapshot> periodSnapshots,
        IEnumerable<SkyEvent> events,
        GocharaRules rules,
        string referencePlace)
    {
        ArgumentNullException.ThrowIfNull(first);
        ArgumentNullException.ThrowIfNull(events);
        if (period == HoroscopePeriod.Daily)
        {
            throw new ArgumentException("Use Daily for daily fact sheets.", nameof(period));
        }

        var inPeriod = events.Where(e => e.Date >= start && e.Date <= end && Keep(period, e));
        var rashiEvents = ForRashi(rashi, inPeriod, rules);
        var transits = Transits(rashi, first, rules, includeMoon: false)
            .Where(t => period != HoroscopePeriod.Yearly || YearlyGrahas.Contains(t.Graha))
            .ToList();
        return new HoroscopeFactSheet(
            rashi,
            period,
            start,
            end,
            rules.Version,
            referencePlace,
            null,
            null,
            null,
            transits,
            SaturnStatusFor(rashi, first[Planet.Saturn].Sign),
            Retrograde(periodSnapshots.Append(first), rashiEvents),
            first.Planets.Where(p => p.IsCombust && p.Planet != Planet.Moon).Select(p => p.Planet).Order().ToList(),
            rashiEvents);
    }

    private static bool Keep(HoroscopePeriod period, SkyEvent e)
    {
        var lunation = e.Kind is SkyEventKind.Amavasya or SkyEventKind.Purnima or SkyEventKind.SolarEclipse or SkyEventKind.LunarEclipse;
        var eclipse = e.Kind is SkyEventKind.SolarEclipse or SkyEventKind.LunarEclipse;
        return period == HoroscopePeriod.Yearly
            ? eclipse || (YearlyGrahas.Contains(e.Graha) && e.Kind == SkyEventKind.SignChange)
            : lunation || e.Graha != Planet.Moon; // the Moon's own sign changes are too frequent for a month
    }

    private static List<Planet> Retrograde(IEnumerable<SkySnapshot> snapshots, IEnumerable<RashiEvent> events) =>
        snapshots.SelectMany(s => s.Planets.Where(p => p.IsRetrograde).Select(p => p.Planet))
            .Concat(events.Where(e => e.Kind == SkyEventKind.RetrogradeStart).Select(e => e.Graha))
            .Where(p => p is not (Planet.Rahu or Planet.Ketu))
            .Distinct()
            .Order()
            .ToList();
}
