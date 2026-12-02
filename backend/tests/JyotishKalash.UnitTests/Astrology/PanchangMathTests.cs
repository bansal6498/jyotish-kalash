using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.UnitTests.Astrology;

public sealed class PanchangMathTests
{
    private static readonly TimeSpan Ist = TimeSpan.FromMinutes(330);

    private static DateTimeOffset T(int h, int m) => new(2026, 12, 2, h, m, 0, Ist);

    [Fact]
    public void Apparent_sun_times_move_about_four_minutes_at_25_degrees_in_december()
    {
        // VedAstro (Sun's centre) for Baran gave about 06:57 and 17:29; drikpanchang shows 06:53 and 17:34.
        var (rise, set) = PanchangMath.ApparentSunTimes(T(6, 57), T(17, 29), 25.1);

        Assert.InRange((T(6, 57) - rise).TotalMinutes, 3.5, 5);
        Assert.InRange((set - T(17, 29)).TotalMinutes, 3.5, 5);
    }

    [Fact]
    public void Shift_grows_with_latitude()
    {
        var (riseLow, _) = PanchangMath.ApparentSunTimes(T(7, 0), T(17, 30), 10);
        var (riseHigh, _) = PanchangMath.ApparentSunTimes(T(7, 30), T(16, 40), 43.7);

        Assert.True((T(7, 30) - riseHigh) > (T(7, 0) - riseLow));
    }

    [Fact]
    public void Kaal_windows_for_wednesday_match_drikpanchang()
    {
        // Baran 2026-12-02 (drikpanchang): sunrise 06:53, sunset 17:34.
        var rise = T(6, 53);
        var set = T(17, 34);

        Assert.Equal(new TimeWindow(T(12, 13), T(13, 33)), PanchangMath.RahuKaal(rise, set, DayOfWeek.Wednesday));
        Assert.Equal(new TimeWindow(T(8, 13), T(9, 33)), PanchangMath.Yamaganda(rise, set, DayOfWeek.Wednesday));
        Assert.Equal(new TimeWindow(T(10, 53), T(12, 13)), PanchangMath.Gulika(rise, set, DayOfWeek.Wednesday));
        Assert.Null(PanchangMath.Abhijit(rise, set, DayOfWeek.Wednesday));
    }

    [Theory]
    [InlineData(DayOfWeek.Sunday, 8)]
    [InlineData(DayOfWeek.Monday, 2)]
    [InlineData(DayOfWeek.Tuesday, 7)]
    [InlineData(DayOfWeek.Wednesday, 5)]
    [InlineData(DayOfWeek.Thursday, 6)]
    [InlineData(DayOfWeek.Friday, 4)]
    [InlineData(DayOfWeek.Saturday, 3)]
    public void Rahu_kaal_eighth_by_weekday(DayOfWeek day, int part)
    {
        // A 12-hour day from 06:00: each eighth is 90 minutes.
        var rahu = PanchangMath.RahuKaal(T(6, 0), T(18, 0), day);

        Assert.Equal(T(6, 0).AddMinutes(90 * (part - 1)), rahu.Start);
    }

    [Fact]
    public void Abhijit_is_the_eighth_muhurta_on_other_days()
    {
        Assert.Equal(new TimeWindow(T(11, 36), T(12, 24)), PanchangMath.Abhijit(T(6, 0), T(18, 0), DayOfWeek.Thursday));
    }

    [Theory]
    [InlineData(32.1, 59.96, LunarMonth.Jyeshtha, true)]   // 2026-05-17 → 06-15: no sankranti (drik: Adhika Jyeshtha)
    [InlineData(59.96, 88.5, LunarMonth.Jyeshtha, false)]  // 2026-06-15 → 07-14: Nija Jyeshtha
    [InlineData(205.0, 234.0, LunarMonth.Kartika, false)]  // Sun in Libra at the opening new moon
    [InlineData(350.0, 19.0, LunarMonth.Chaitra, false)]   // Sun in Pisces → Chaitra
    public void Amanta_month_from_the_sun_at_new_moons(double opening, double closing, LunarMonth month, bool adhika)
    {
        Assert.Equal((month, adhika), PanchangMath.AmantaMonth(opening, closing));
    }
}
