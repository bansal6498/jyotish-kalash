using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Consultations;

namespace JyotishKalash.UnitTests.Hardening;

public sealed class HardeningValidatorTests
{
    [Theory]
    [InlineData(null, null, true)]
    [InlineData("2026-12-01", null, true)]
    [InlineData("2026-12-01", "2027-12-01", true)] // 365 days
    [InlineData("2026-12-01", "2027-12-03", false)] // 367 days
    [InlineData("2026-12-10", "2026-12-01", false)]
    public void Blocked_periods_query_range_is_bounded(string? from, string? to, bool valid)
    {
        var query = new BlockedPeriodsQuery { From = from is null ? null : DateOnly.Parse(from, System.Globalization.CultureInfo.InvariantCulture), To = to is null ? null : DateOnly.Parse(to, System.Globalization.CultureInfo.InvariantCulture) };
        Assert.Equal(valid, new BlockedPeriodsQueryValidator().Validate(query).IsValid);
    }

    [Theory]
    [InlineData(null, true)]
    [InlineData(0, true)]
    [InlineData(-6, true)]
    [InlineData(-8, false)]
    [InlineData(700, true)]
    [InlineData(800, false)]
    public void Publish_time_is_within_reason(int? daysFromNow, bool valid)
    {
        var clock = TestDb.Clock();
        var request = new PublishHoroscopeDayRequest(daysFromNow is null ? null : clock.GetUtcNow().AddDays(daysFromNow.Value));
        Assert.Equal(valid, new PublishHoroscopeDayRequestValidator(clock).Validate(request).IsValid);
    }
}
