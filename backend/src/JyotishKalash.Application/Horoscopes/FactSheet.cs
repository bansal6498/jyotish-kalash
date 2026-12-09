using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.Application.Horoscopes;

/// <summary>Saturn's standing from a Moon sign.</summary>
public enum SaturnStatus
{
    /// <summary>Sade Sati, rising phase: Saturn in the 12th from the Moon.</summary>
    SadeSatiPhase1,

    /// <summary>Sade Sati, peak phase: Saturn over the Moon sign.</summary>
    SadeSatiPhase2,

    /// <summary>Sade Sati, setting phase: Saturn in the 2nd from the Moon.</summary>
    SadeSatiPhase3,

    /// <summary>Dhaiya (Kantak Shani): Saturn in the 4th from the Moon.</summary>
    DhaiyaFourth,

    /// <summary>Dhaiya (Ashtama Shani): Saturn in the 8th from the Moon.</summary>
    DhaiyaEighth,
}

/// <summary>Something that happens in the sky, the same for every Rashi.</summary>
public enum SkyEventKind
{
    /// <summary>A graha (not the Sun) enters a sign.</summary>
    SignChange,

    /// <summary>The Sun enters a sign.</summary>
    Sankranti,

    /// <summary>A graha turns retrograde.</summary>
    RetrogradeStart,

    /// <summary>A graha turns direct.</summary>
    DirectStart,

    /// <summary>New moon.</summary>
    Amavasya,

    /// <summary>Full moon.</summary>
    Purnima,

    /// <summary>Solar eclipse (at a new moon close to a node; visibility from India not checked).</summary>
    SolarEclipse,

    /// <summary>Lunar eclipse (at a full moon close to a node; visibility from India not checked).</summary>
    LunarEclipse,
}

/// <summary>A sky event, dated in the reference time zone.</summary>
/// <param name="Date">Local date of <paramref name="Moment"/>.</param>
/// <param name="Moment">Estimated moment (interpolated between daily positions, so good to a few hours).</param>
/// <param name="Kind">What happens.</param>
/// <param name="Graha">The graha that changes sign or direction; the Moon for Amavasya, Purnima and eclipses.</param>
/// <param name="Sign">Sign entered; for stations the graha's sign; for Amavasya, Purnima and eclipses the Moon's sign.</param>
/// <param name="Retrograde">Sign changes: entered moving backwards (from the next sign).</param>
public sealed record SkyEvent(DateOnly Date, DateTimeOffset Moment, SkyEventKind Kind, Planet Graha, ZodiacSign Sign, bool Retrograde = false);

/// <summary>A graha's transit as seen from one Rashi.</summary>
/// <param name="Graha">Graha.</param>
/// <param name="Sign">Sign it is in.</param>
/// <param name="Degree">Degrees within the sign (one decimal).</param>
/// <param name="Nakshatra">Nakshatra.</param>
/// <param name="Pada">Pada 1–4.</param>
/// <param name="House">House from the Moon sign, 1–12.</param>
/// <param name="Nature">Gochara result for that house.</param>
/// <param name="Retrograde">Retrograde (Rahu and Ketu always).</param>
/// <param name="Combust">Combust.</param>
public sealed record TransitFact(
    Planet Graha,
    ZodiacSign Sign,
    double Degree,
    Nakshatra Nakshatra,
    int Pada,
    int House,
    TransitNature Nature,
    bool Retrograde,
    bool Combust);

/// <summary>A sky event as seen from one Rashi.</summary>
/// <param name="Date">Local date.</param>
/// <param name="Kind">What happens.</param>
/// <param name="Graha">Graha involved.</param>
/// <param name="Sign">Sign (see <see cref="SkyEvent"/>).</param>
/// <param name="House">House of <paramref name="Sign"/> from the Moon sign.</param>
/// <param name="Nature">Gochara result of the graha in that house (sign changes and stations only).</param>
/// <param name="SaturnStatusBefore">Saturn sign changes: the Rashi's Saturn status before (null = none).</param>
/// <param name="SaturnStatusAfter">Saturn sign changes: the status after (null = none).</param>
public sealed record RashiEvent(
    DateOnly Date,
    SkyEventKind Kind,
    Planet Graha,
    ZodiacSign Sign,
    int House,
    TransitNature? Nature,
    SaturnStatus? SaturnStatusBefore,
    SaturnStatus? SaturnStatusAfter);

/// <summary>Panchang values of the day at the reference place (at sunrise; from the 06:00 positions if Panchang failed).</summary>
/// <param name="Vara">Weekday.</param>
/// <param name="Tithi">Tithi 1–30 (15 Purnima, 30 Amavasya).</param>
/// <param name="Paksha">Paksha.</param>
/// <param name="Yoga">Nitya yoga (null when taken from positions).</param>
/// <param name="Karana">Karana (null when taken from positions).</param>
/// <param name="AtSunrise">True: from the Panchang at sunrise. False: worked out from the 06:00 positions.</param>
public sealed record DayPanchang(DayOfWeek Vara, int Tithi, Paksha Paksha, Yoga? Yoga, Karana? Karana, bool AtSunrise);

/// <summary>
/// Everything the writer may say about one Rashi for one period. Built by <see cref="GocharaEngine"/> from sky data
/// only; the writer must not state any position that is not here.
/// </summary>
/// <param name="Rashi">Moon sign.</param>
/// <param name="Period">Daily, monthly or yearly.</param>
/// <param name="Start">First day of the period.</param>
/// <param name="End">Last day of the period.</param>
/// <param name="RulesVersion">Gochara table version.</param>
/// <param name="ReferencePlace">Where the sky is taken from (e.g. New Delhi, 06:00 IST).</param>
/// <param name="MoonHouse">Daily: the Moon's house from the Rashi.</param>
/// <param name="MoonNakshatra">Daily: the Moon's nakshatra.</param>
/// <param name="Panchang">Daily: Panchang values.</param>
/// <param name="Transits">All grahas on the first day (monthly and yearly leave out the Moon).</param>
/// <param name="SaturnStatus">Saturn status on the first day; null = none.</param>
/// <param name="RetrogradeGrahas">Grahas retrograde at any time in the period (not Rahu/Ketu).</param>
/// <param name="CombustGrahas">Grahas combust on the first day.</param>
/// <param name="Events">Dated events in the period, oldest first.</param>
public sealed record HoroscopeFactSheet(
    ZodiacSign Rashi,
    HoroscopePeriod Period,
    DateOnly Start,
    DateOnly End,
    string RulesVersion,
    string ReferencePlace,
    int? MoonHouse,
    Nakshatra? MoonNakshatra,
    DayPanchang? Panchang,
    IReadOnlyList<TransitFact> Transits,
    SaturnStatus? SaturnStatus,
    IReadOnlyList<Planet> RetrogradeGrahas,
    IReadOnlyList<Planet> CombustGrahas,
    IReadOnlyList<RashiEvent> Events)
{
    /// <summary>Signs any graha occupies or enters in the period (for the fact check).</summary>
    public IReadOnlySet<ZodiacSign> SignsOf(Planet graha) =>
        Transits.Where(t => t.Graha == graha).Select(t => t.Sign)
            .Concat(Events.Where(e => e.Graha == graha && e.Kind is SkyEventKind.SignChange or SkyEventKind.Sankranti).Select(e => e.Sign))
            .ToHashSet();

    /// <summary>Houses a graha occupies or enters in the period, from the Rashi.</summary>
    public IReadOnlySet<int> HousesOf(Planet graha) =>
        Transits.Where(t => t.Graha == graha).Select(t => t.House)
            .Concat(Events.Where(e => e.Graha == graha && e.Kind is SkyEventKind.SignChange or SkyEventKind.Sankranti).Select(e => e.House))
            .ToHashSet();
}
