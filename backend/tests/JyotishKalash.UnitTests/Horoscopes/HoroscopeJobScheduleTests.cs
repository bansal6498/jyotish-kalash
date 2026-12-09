using JyotishKalash.Infrastructure.Horoscopes;

namespace JyotishKalash.UnitTests.Horoscopes;

public sealed class HoroscopeJobScheduleTests
{
    private static readonly TimeZoneInfo Ist = TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata");
    private static readonly TimeOnly OneAm = new(1, 0);

    [Theory]
    [InlineData("2026-12-09T00:30:00+05:30", "2026-12-09T01:00:00+05:30")] // before the run time: same day
    [InlineData("2026-12-09T01:00:00+05:30", "2026-12-10T01:00:00+05:30")] // at the run time: next day
    [InlineData("2026-12-09T14:00:00+05:30", "2026-12-10T01:00:00+05:30")] // later in the day: next day
    [InlineData("2026-12-08T20:00:00+00:00", "2026-12-10T01:00:00+05:30")] // 01:30 IST on the 9th, given in UTC
    [InlineData("2026-12-31T23:59:00+05:30", "2027-01-01T01:00:00+05:30")] // across the year end
    public void Next_run_is_the_next_run_time_in_ist(string now, string expected) =>
        Assert.Equal(DateTimeOffset.Parse(expected, System.Globalization.CultureInfo.InvariantCulture), HoroscopeGenerationJob.NextRun(DateTimeOffset.Parse(now, System.Globalization.CultureInfo.InvariantCulture), OneAm, Ist));
}
