using JyotishKalash.Domain.Astrology;
using JyotishKalash.Domain.Common;

namespace JyotishKalash.Application.Astrology;

/// <summary>Birth details for a calculation: local wall-clock time at the birth place + IANA zone.</summary>
/// <param name="Name">Person's name (display only).</param>
/// <param name="Gender">Gender (used to assign boy/girl in matching).</param>
/// <param name="BirthDate">Local birth date.</param>
/// <param name="BirthTime">Local birth time; null when unknown (12:00 is used and lagna-based results are unreliable).</param>
/// <param name="PlaceName">Birth place label.</param>
/// <param name="Latitude">Latitude, −90..90.</param>
/// <param name="Longitude">Longitude, −180..180.</param>
/// <param name="TimeZoneId">IANA time zone id, e.g. Asia/Kolkata.</param>
public sealed record BirthInput(
    string Name,
    Gender Gender,
    DateOnly BirthDate,
    TimeOnly? BirthTime,
    string PlaceName,
    double Latitude,
    double Longitude,
    string TimeZoneId)
{
    /// <summary>Time used for the calculation (noon when the birth time is unknown).</summary>
    public TimeOnly EffectiveTime => BirthTime ?? new TimeOnly(12, 0);
}

/// <summary>A place for Panchang.</summary>
public sealed record PlaceInput(double Latitude, double Longitude, string TimeZoneId)
{
    /// <summary>Cache key: coordinates rounded to 0.01° (about 1 km) + zone.</summary>
    public string Key => FormattableString.Invariant($"{Math.Round(Latitude, 2):0.00},{Math.Round(Longitude, 2):0.00},{TimeZoneId}");
}

/// <summary>Calculation settings recorded with every result.</summary>
/// <param name="Ayanamsa">Ayanamsa, e.g. LAHIRI.</param>
/// <param name="NodeType">Rahu/Ketu node: mean or true.</param>
/// <param name="DasaSystem">Dasha system and starting point, e.g. VimshottariJanma.</param>
/// <param name="DasaYearConvention">Year length used for dasha dates, e.g. MeanTropical, TrueSiderealSolar or Fixed360Days.</param>
/// <param name="MatchingTables">Version of our Ashtakoota tables.</param>
public sealed record AstrologySettings(
    string Ayanamsa,
    string NodeType,
    string DasaSystem,
    string DasaYearConvention,
    string MatchingTables);

/// <summary>A provider result with the raw provider data and the settings used.</summary>
public sealed record ProviderResult<T>(T Result, string RawJson, AstrologySettings Settings);

// ---------- Chart ----------

/// <summary>Lagna (ascendant).</summary>
/// <param name="Sign">Rasi sign.</param>
/// <param name="DegreeInSign">Degrees within the sign, 0–30.</param>
/// <param name="Longitude">Sidereal longitude, 0–360.</param>
/// <param name="Nakshatra">Nakshatra of the lagna degree.</param>
/// <param name="Pada">Pada 1–4.</param>
public sealed record LagnaInfo(ZodiacSign Sign, double DegreeInSign, double Longitude, Nakshatra Nakshatra, int Pada);

/// <summary>One planet in the rasi (D1) chart.</summary>
/// <param name="Planet">Planet.</param>
/// <param name="Sign">Rasi sign.</param>
/// <param name="DegreeInSign">Degrees within the sign, 0–30.</param>
/// <param name="Longitude">Sidereal longitude, 0–360.</param>
/// <param name="House">House 1–12 counted from the lagna sign (whole-sign houses).</param>
/// <param name="Nakshatra">Nakshatra.</param>
/// <param name="Pada">Pada 1–4.</param>
/// <param name="NakshatraLord">Lord of the nakshatra.</param>
/// <param name="IsRetrograde">Retrograde (Rahu and Ketu always are).</param>
/// <param name="IsCombust">Combust (too close to the Sun).</param>
/// <param name="Dignity">Dignity in the rasi sign.</param>
public sealed record PlanetPosition(
    Planet Planet,
    ZodiacSign Sign,
    double DegreeInSign,
    double Longitude,
    int House,
    Nakshatra Nakshatra,
    int Pada,
    Planet NakshatraLord,
    bool IsRetrograde,
    bool IsCombust,
    Dignity Dignity);

/// <summary>A house of the rasi chart.</summary>
/// <param name="Number">1–12.</param>
/// <param name="Sign">Sign on the house (whole-sign).</param>
/// <param name="Lord">Lord of that sign.</param>
/// <param name="Planets">Planets in the house.</param>
public sealed record HouseInfo(int Number, ZodiacSign Sign, Planet Lord, IReadOnlyList<Planet> Planets);

/// <summary>A planet's sign in a divisional chart.</summary>
public sealed record VargaPlacement(Planet Planet, ZodiacSign Sign);

/// <summary>A divisional chart: lagna sign and each planet's sign. Houses are counted from the lagna sign.</summary>
public sealed record VargaChart(Varga Varga, ZodiacSign Lagna, IReadOnlyList<VargaPlacement> Planets);

/// <summary>A Vimshottari period. Intervals are half-open [Start, End).</summary>
/// <param name="Lord">Period lord.</param>
/// <param name="Level">1 = maha, 2 = antar, 3 = pratyantar.</param>
/// <param name="Start">Start (inclusive).</param>
/// <param name="End">End (exclusive).</param>
/// <param name="SubPeriods">Next level down.</param>
public sealed record DashaPeriod(Planet Lord, int Level, DateTimeOffset Start, DateTimeOffset End, IReadOnlyList<DashaPeriod> SubPeriods);

/// <summary>Manglik (Kuja) dosha.</summary>
/// <remarks>
/// Rule (astrologer, 2026-12-07): Mars in house 1, 2, 4, 7, 8 or 12 from the lagna is Manglik.
/// Mars in those houses only from the Moon is Anshik (partial) Mangal.
/// <see cref="IsManglik"/> and <see cref="IsAnshikMangal"/> are derived, so charts stored under the old rule read correctly.
/// </remarks>
/// <param name="FromLagna">Mars in a Manglik house counting from the lagna.</param>
/// <param name="FromMoon">Mars in a Manglik house counting from the Moon.</param>
/// <param name="MarsHouseFromLagna">Mars's house from the lagna.</param>
/// <param name="MarsHouseFromMoon">Mars's house from the Moon.</param>
/// <param name="ProviderScore">Provider's Kuja dosha score (VedAstro: weighted Mars/Saturn/Rahu/Ketu/Sun score with cancellations); higher is stronger.</param>
public sealed record ManglikInfo(bool FromLagna, bool FromMoon, int MarsHouseFromLagna, int MarsHouseFromMoon, double? ProviderScore)
{
    /// <summary>Houses (from lagna or Moon) that count for Mangal dosha.</summary>
    public static readonly IReadOnlySet<int> ManglikHouses = new HashSet<int> { 1, 2, 4, 7, 8, 12 };

    /// <summary>Manglik: Mars in house 1, 2, 4, 7, 8 or 12 from the lagna.</summary>
    public bool IsManglik => FromLagna;

    /// <summary>Anshik (partial) Mangal: the rule is met from the Moon but not from the lagna.</summary>
    public bool IsAnshikMangal => !FromLagna && FromMoon;

    public static ManglikInfo From(ZodiacSign lagna, ZodiacSign moon, ZodiacSign mars, double? providerScore)
    {
        var fromLagna = Zodiac.HouseFrom(lagna, mars);
        var fromMoon = Zodiac.HouseFrom(moon, mars);
        return new ManglikInfo(ManglikHouses.Contains(fromLagna), ManglikHouses.Contains(fromMoon), fromLagna, fromMoon, providerScore);
    }
}

/// <summary>A full Kundli in our own shape.</summary>
/// <param name="Lagna">Ascendant.</param>
/// <param name="MoonSign">Moon's rasi.</param>
/// <param name="MoonNakshatra">Moon's nakshatra (janma nakshatra).</param>
/// <param name="MoonPada">Moon's pada.</param>
/// <param name="TimeUnknown">Birth time unknown: lagna, houses and dasha dates are approximate.</param>
/// <param name="Planets">Planets in D1.</param>
/// <param name="Houses">Houses 1–12 of D1.</param>
/// <param name="Vargas">D1, D2, D3, D7, D9, D10, D12.</param>
/// <param name="Dasha">Vimshottari mahadashas with antar and pratyantar.</param>
/// <param name="Manglik">Manglik details.</param>
public sealed record ChartResult(
    LagnaInfo Lagna,
    ZodiacSign MoonSign,
    Nakshatra MoonNakshatra,
    int MoonPada,
    bool TimeUnknown,
    IReadOnlyList<PlanetPosition> Planets,
    IReadOnlyList<HouseInfo> Houses,
    IReadOnlyList<VargaChart> Vargas,
    IReadOnlyList<DashaPeriod> Dasha,
    ManglikInfo Manglik);

// ---------- Matching ----------

/// <summary>One person in a match, as far as matching needs.</summary>
/// <param name="Name">Name.</param>
/// <param name="MoonSign">Moon rasi.</param>
/// <param name="MoonDegreeInSign">Moon's degrees within its sign (decides Vashya for Sagittarius/Capricorn).</param>
/// <param name="Nakshatra">Moon nakshatra.</param>
/// <param name="Pada">Pada 1–4.</param>
/// <param name="Manglik">Manglik details.</param>
public sealed record MatchPerson(string Name, ZodiacSign MoonSign, double MoonDegreeInSign, Nakshatra Nakshatra, int Pada, ManglikInfo Manglik);

/// <summary>One koota.</summary>
/// <param name="Koota">Koota.</param>
/// <param name="Obtained">Points obtained.</param>
/// <param name="Max">Maximum points (1–8).</param>
/// <param name="BoyValue">Boy's attribute key, e.g. <c>brahmin</c>, <c>horse</c>, <c>deva</c>, <c>adi</c>.</param>
/// <param name="GirlValue">Girl's attribute key.</param>
public sealed record KootaScore(Koota Koota, double Obtained, int Max, string BoyValue, string GirlValue);

/// <summary>Ashtakoota (Guna Milan) result.</summary>
/// <param name="Boy">Boy.</param>
/// <param name="Girl">Girl.</param>
/// <param name="Kootas">The 8 kootas in order Varna … Nadi.</param>
/// <param name="Total">Total points of 36.</param>
/// <param name="Max">Always 36.</param>
/// <param name="NadiDosha">Same nadi (0 of 8).</param>
/// <param name="BhakootDosha">Bhakoot 0 of 7 (2/12, 5/9 or 6/8 moon signs).</param>
/// <param name="Verdict">Verdict from the raw total (cancellations do not change it).</param>
/// <param name="Cancellations">Approved exceptions that cancel a present Nadi or Bhakoot dosha. The raw score is kept.</param>
public sealed record MatchResult(
    MatchPerson Boy,
    MatchPerson Girl,
    IReadOnlyList<KootaScore> Kootas,
    double Total,
    int Max,
    bool NadiDosha,
    bool BhakootDosha,
    MatchVerdict Verdict,
    IReadOnlyList<DoshaCancellation> Cancellations)
{
    /// <summary>Nadi dosha present and not cancelled.</summary>
    public bool NadiDoshaActive => NadiDosha && !(Cancellations ?? []).Any(c => c.Dosha == Koota.Nadi);

    /// <summary>Bhakoot dosha present and not cancelled.</summary>
    public bool BhakootDoshaActive => BhakootDosha && !(Cancellations ?? []).Any(c => c.Dosha == Koota.Bhakoot);

    /// <summary>Exactly one of the two is Manglik (from the lagna). Anshik Mangal does not count. Derived, so stored matches follow the current rule.</summary>
    public bool ManglikMismatch => Boy.Manglik.IsManglik != Girl.Manglik.IsManglik;
}

/// <summary>A dosha cancelled by an approved exception. Apps explain <paramref name="Rule"/> in their own language.</summary>
/// <param name="Dosha"><c>nadi</c> or <c>bhakoot</c>.</param>
/// <param name="Rule">The exception that applies.</param>
public sealed record DoshaCancellation(Koota Dosha, DoshaCancellationRule Rule);

// ---------- Panchang ----------

/// <summary>A time window.</summary>
public sealed record TimeWindow(DateTimeOffset Start, DateTimeOffset End);

/// <summary>One of the 16 Choghadiya muhurtas of a Vedic day (8 from sunrise to sunset, 8 from sunset to next sunrise).</summary>
/// <param name="Name">Choghadiya.</param>
/// <param name="Start">Start, to the minute.</param>
/// <param name="End">End, to the minute (the next one's start).</param>
/// <param name="IsNight">Between sunset and the next sunrise.</param>
public sealed record ChoghadiyaPeriod(Choghadiya Name, DateTimeOffset Start, DateTimeOffset End, bool IsNight);

/// <summary>Tithi at sunrise.</summary>
/// <param name="Number">1–30 (1–15 Shukla, 16–30 Krishna; 15 Purnima, 30 Amavasya).</param>
/// <param name="Paksha">Paksha.</param>
/// <param name="EndsAt">When this tithi ends; null if not found.</param>
public sealed record TithiInfo(int Number, Paksha Paksha, DateTimeOffset? EndsAt);

/// <summary>Moon nakshatra at sunrise.</summary>
public sealed record PanchangNakshatra(Nakshatra Nakshatra, int Pada, DateTimeOffset? EndsAt);

/// <summary>Panchang for a place and local date, taken at local sunrise.</summary>
/// <param name="Date">Local date.</param>
/// <param name="Latitude">Latitude.</param>
/// <param name="Longitude">Longitude.</param>
/// <param name="TimeZoneId">IANA zone; all times carry this zone's offset.</param>
/// <param name="Sunrise">Visible sunrise (upper limb with refraction), to the minute.</param>
/// <param name="Sunset">Visible sunset, to the minute.</param>
/// <param name="Vara">Weekday (Vedic day runs sunrise to sunrise).</param>
/// <param name="Tithi">Tithi at sunrise.</param>
/// <param name="Paksha">Paksha at sunrise.</param>
/// <param name="Nakshatra">Moon nakshatra at sunrise.</param>
/// <param name="Yoga">Nitya yoga at sunrise.</param>
/// <param name="Karana">Karana at sunrise.</param>
/// <param name="LunarMonth">Amanta lunar month.</param>
/// <param name="IsAdhikaMonth">Adhika (extra) month.</param>
/// <param name="RahuKaal">Rahu Kaal.</param>
/// <param name="Yamaganda">Yamaganda.</param>
/// <param name="Gulika">Gulika Kaal.</param>
/// <param name="Abhijit">Abhijit muhurta (8th of 15 day muhurtas); none on Wednesdays.</param>
/// <param name="NextSunrise">Visible sunrise of the next date (end of this Vedic day), to the minute.</param>
/// <param name="Choghadiya">The 16 Choghadiya muhurtas from sunrise to the next sunrise, in order.</param>
public sealed record PanchangResult(
    DateOnly Date,
    double Latitude,
    double Longitude,
    string TimeZoneId,
    DateTimeOffset Sunrise,
    DateTimeOffset Sunset,
    DayOfWeek Vara,
    TithiInfo Tithi,
    Paksha Paksha,
    PanchangNakshatra Nakshatra,
    Yoga Yoga,
    Karana Karana,
    LunarMonth LunarMonth,
    bool IsAdhikaMonth,
    TimeWindow RahuKaal,
    TimeWindow Yamaganda,
    TimeWindow Gulika,
    TimeWindow? Abhijit,
    DateTimeOffset NextSunrise,
    IReadOnlyList<ChoghadiyaPeriod> Choghadiya);
