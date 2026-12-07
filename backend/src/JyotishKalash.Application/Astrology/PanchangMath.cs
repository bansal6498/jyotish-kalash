using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.Application.Astrology;

/// <summary>
/// Panchang rules applied on top of provider data (no ephemeris of our own). Checked against drikpanchang.com on
/// 2026-12-02 (Astrology/panchang-golden.json).
/// </summary>
public static class PanchangMath
{
    /// <summary>Sun's altitude at visible sunrise/sunset: 34′ refraction + 16′ semi-diameter.</summary>
    private const double ApparentHorizonDegrees = 0.8333;

    /// <summary>
    /// Visible sunrise/sunset from geometric ones (Sun's centre on the horizon, as VedAstro reports them — ~4–5 minutes
    /// later/earlier than published Panchangs). The Sun's altitude rate at the horizon is derived from the geometric day length
    /// and latitude, so no ephemeris is needed.
    /// </summary>
    public static (DateTimeOffset Sunrise, DateTimeOffset Sunset) ApparentSunTimes(DateTimeOffset geometricSunrise, DateTimeOffset geometricSunset, double latitude)
    {
        var dayHours = (geometricSunset - geometricSunrise).TotalHours;
        var halfDay = Radians(dayHours * 15 / 2); // hour angle at rise/set
        var phi = Radians(latitude);

        // cos H0 = −tan φ · tan δ  ⇒  δ; altitude rate at the horizon = 15°/h · cos φ · cos δ · sin H0.
        var declination = Math.Abs(latitude) < 1e-6 ? 0 : Math.Atan(-Math.Cos(halfDay) / Math.Tan(phi));
        var degreesPerHour = 15 * Math.Cos(phi) * Math.Cos(declination) * Math.Sin(halfDay);
        if (degreesPerHour < 1)
        {
            return (geometricSunrise, geometricSunset); // near-polar day/night: leave as reported
        }

        var shift = TimeSpan.FromHours(ApparentHorizonDegrees / degreesPerHour);
        return (geometricSunrise - shift, geometricSunset + shift);
    }

    /// <summary>Which eighth of the daytime (1–8) each period occupies, Sunday first.</summary>
    private static readonly int[] RahuPart = [8, 2, 7, 5, 6, 4, 3];
    private static readonly int[] YamagandaPart = [5, 4, 3, 2, 1, 7, 6];
    private static readonly int[] GulikaPart = [7, 6, 5, 4, 3, 2, 1];

    public static TimeWindow RahuKaal(DateTimeOffset sunrise, DateTimeOffset sunset, DayOfWeek day) => Eighth(sunrise, sunset, RahuPart[(int)day]);

    public static TimeWindow Yamaganda(DateTimeOffset sunrise, DateTimeOffset sunset, DayOfWeek day) => Eighth(sunrise, sunset, YamagandaPart[(int)day]);

    public static TimeWindow Gulika(DateTimeOffset sunrise, DateTimeOffset sunset, DayOfWeek day) => Eighth(sunrise, sunset, GulikaPart[(int)day]);

    /// <summary>Abhijit: 8th of the 15 day muhurtas. Not observed on Wednesdays (as in drikpanchang).</summary>
    public static TimeWindow? Abhijit(DateTimeOffset sunrise, DateTimeOffset sunset, DayOfWeek day)
    {
        if (day == DayOfWeek.Wednesday)
        {
            return null;
        }

        var muhurta = (sunset - sunrise) / 15;
        return new TimeWindow(TrimToMinute(sunrise + (muhurta * 7)), TrimToMinute(sunrise + (muhurta * 8)));
    }

    /// <summary>
    /// The 16 Choghadiya: daytime and night each split into 8 equal parts. The day opens with the weekday lord's choghadiya
    /// and steps forward through <see cref="Domain.Astrology.Choghadiya"/>; the night opens with that of the lord five
    /// weekdays on (e.g. Sunday night opens with Thursday's Shubh) and steps back two at a time. Matches drikpanchang.
    /// </summary>
    public static IReadOnlyList<ChoghadiyaPeriod> Choghadiya(DateTimeOffset sunrise, DateTimeOffset sunset, DateTimeOffset nextSunrise, DayOfWeek day)
    {
        var first = ChoghadiyaDayStart[(int)day];
        var periods = new List<ChoghadiyaPeriod>(16);
        var dayPart = (sunset - sunrise) / 8;
        var nightPart = (nextSunrise - sunset) / 8;
        for (var i = 0; i < 8; i++)
        {
            periods.Add(new ChoghadiyaPeriod(
                (Domain.Astrology.Choghadiya)((first + i) % 7),
                TrimToMinute(sunrise + (dayPart * i)),
                TrimToMinute(i == 7 ? sunset : sunrise + (dayPart * (i + 1))),
                IsNight: false));
        }

        for (var i = 0; i < 8; i++)
        {
            periods.Add(new ChoghadiyaPeriod(
                (Domain.Astrology.Choghadiya)(((first + 5 - (2 * i)) % 7 + 7) % 7),
                TrimToMinute(sunset + (nightPart * i)),
                TrimToMinute(i == 7 ? nextSunrise : sunset + (nightPart * (i + 1))),
                IsNight: true));
        }

        return periods;
    }

    /// <summary>Opening day choghadiya, Sunday first: Udveg, Amrit, Rog, Labh, Shubh, Char, Kaal.</summary>
    private static readonly int[] ChoghadiyaDayStart = [0, 3, 6, 2, 5, 1, 4];

    /// <summary>
    /// Amanta month from the Sun's sidereal longitude at the new moons that open and close it. The month is named after the
    /// sign the Sun is in when it opens (Sun in Pisces → Chaitra). If the Sun has not changed sign by the closing new moon,
    /// no sankranti fell in the month and it is Adhika, named like the month that follows.
    /// </summary>
    public static (LunarMonth Month, bool IsAdhika) AmantaMonth(double sunAtOpeningNewMoon, double sunAtClosingNewMoon)
    {
        var opening = SignIndex(sunAtOpeningNewMoon);
        var closing = SignIndex(sunAtClosingNewMoon);
        return ((LunarMonth)((opening + 1) % 12), opening == closing);
    }

    private static int SignIndex(double longitude) => (int)Math.Floor((((longitude % 360) + 360) % 360) / 30);

    private static TimeWindow Eighth(DateTimeOffset sunrise, DateTimeOffset sunset, int part)
    {
        var eighth = (sunset - sunrise) / 8;
        return new TimeWindow(TrimToMinute(sunrise + (eighth * (part - 1))), TrimToMinute(sunrise + (eighth * part)));
    }

    private static double Radians(double degrees) => degrees * Math.PI / 180;

    /// <summary>Panchangs print minutes; drikpanchang drops the seconds (13:33:30 prints as 13:33), so we do too.</summary>
    public static DateTimeOffset TrimToMinute(DateTimeOffset t) =>
        new(t.Year, t.Month, t.Day, t.Hour, t.Minute, 0, t.Offset);
}
