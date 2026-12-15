using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Astrologers;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;

namespace JyotishKalash.UnitTests.Astrology;

public sealed class HoroscopeServiceTests
{
    private static readonly DateOnly Day = new(2026, 11, 30);

    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;
    private readonly FakeTimeProvider _clock = TestDb.Clock(); // 2026-11-30 10:00 UTC = 15:30 IST
    private readonly AppDbContext _db;
    private readonly HoroscopeService _service;
    private readonly Guid _adminId = Guid.NewGuid();

    public HoroscopeServiceTests()
    {
        _db = TestDb.Create(_clock);
        _db.Astrologers.Add(new Astrologer { DisplayNameEn = "A", DisplayNameHi = "ए" });
        _db.SaveChanges();
        _service = new HoroscopeService(_db, _clock, Options.Create(new AstrologyOptions()), new AuditLogger(_db, _clock));
    }

    private async Task WriteAllAsync(DateOnly date, HoroscopePeriod period = HoroscopePeriod.Daily)
    {
        foreach (var sign in Enum.GetValues<ZodiacSign>())
        {
            await _service.SaveAsync(_adminId, null, period, date, sign, new SaveHoroscopeRequest($"en {sign}", $"hi {sign}"), _ct);
        }
    }

    [Fact]
    public async Task Today_is_ist() => Assert.Equal(Day, _service.Today());

    [Fact]
    public async Task Day_always_has_12_signs()
    {
        await _service.SaveAsync(_adminId, null, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, new SaveHoroscopeRequest("en", ""), _ct);

        var day = await _service.GetDayAsync(null, HoroscopePeriod.Daily, Day, _ct);

        Assert.Equal(12, day.Signs.Count);
        Assert.Equal("en", day.Signs[(int)ZodiacSign.Leo].TextEn);
        Assert.Equal(HoroscopeStatus.Draft, day.Signs[0].Status);
    }

    [Fact]
    public async Task Publish_needs_all_12_in_both_languages()
    {
        await WriteAllAsync(Day);
        await _service.SaveAsync(_adminId, null, HoroscopePeriod.Daily, Day, ZodiacSign.Pisces, new SaveHoroscopeRequest("en", " "), _ct);

        var ex = await Assert.ThrowsAsync<ConflictException>(() => _service.PublishDayAsync(_adminId, null, HoroscopePeriod.Daily, Day, new(null), _ct));
        Assert.Equal("horoscope.incomplete", ex.Code);
        Assert.Contains("Pisces", ex.Detail, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Draft_is_hidden_published_is_shown_in_both_languages()
    {
        await WriteAllAsync(Day);
        Assert.All(await _service.GetDailyAsync(new DailyHoroscopeQuery { Date = Day }, _ct), h => Assert.False(h.Available));

        await _service.PublishDayAsync(_adminId, null, HoroscopePeriod.Daily, Day, new(null), _ct);

        var leo = Assert.Single(await _service.GetDailyAsync(new DailyHoroscopeQuery { Date = Day, Sign = ZodiacSign.Leo }, _ct));
        Assert.True(leo.Available);
        Assert.Equal(("en Leo", "hi Leo"), (leo.TextEn, leo.TextHi));
        Assert.Equal(12, _db.AuditLogs.Count(a => a.Action == "horoscope.save"));
        Assert.Single(_db.AuditLogs, a => a.Action == "horoscope.publish");
    }

    [Fact]
    public async Task Scheduled_shows_only_after_publish_time()
    {
        await WriteAllAsync(Day);
        await _service.PublishDayAsync(_adminId, null, HoroscopePeriod.Daily, Day, new(_clock.GetUtcNow().AddHours(2)), _ct);

        Assert.False((await _service.GetDailyAsync(new DailyHoroscopeQuery { Date = Day }, _ct))[0].Available);
        _clock.Advance(TimeSpan.FromHours(2));
        Assert.True((await _service.GetDailyAsync(new DailyHoroscopeQuery { Date = Day }, _ct))[0].Available);
    }

    [Fact]
    public async Task Copy_previous_fills_only_empty_signs_as_drafts()
    {
        await WriteAllAsync(Day.AddDays(-1));
        await _service.PublishDayAsync(_adminId, null, HoroscopePeriod.Daily, Day.AddDays(-1), new(null), _ct);
        await _service.SaveAsync(_adminId, null, HoroscopePeriod.Daily, Day, ZodiacSign.Aries, new SaveHoroscopeRequest("mine", "मेरा"), _ct);

        var day = await _service.CopyPreviousDayAsync(_adminId, null, HoroscopePeriod.Daily, Day, _ct);

        Assert.Equal("mine", day.Signs[0].TextEn);
        Assert.Equal("en Taurus", day.Signs[1].TextEn);
        Assert.All(day.Signs, s => Assert.Equal(HoroscopeStatus.Draft, s.Status));
    }

    [Fact]
    public async Task Copy_previous_with_nothing_to_copy_conflicts() =>
        await Assert.ThrowsAsync<ConflictException>(() => _service.CopyPreviousDayAsync(_adminId, null, HoroscopePeriod.Daily, Day, _ct));

    [Fact]
    public async Task Unpublish_hides_again()
    {
        await WriteAllAsync(Day);
        await _service.PublishDayAsync(_adminId, null, HoroscopePeriod.Daily, Day, new(null), _ct);
        await _service.UnpublishDayAsync(_adminId, null, HoroscopePeriod.Daily, Day, _ct);

        Assert.All(await _service.GetDailyAsync(new DailyHoroscopeQuery { Date = Day }, _ct), h => Assert.False(h.Available));
    }

    [Fact]
    public async Task Range_summarises_days()
    {
        await WriteAllAsync(Day);
        await _service.PublishDayAsync(_adminId, null, HoroscopePeriod.Daily, Day, new(null), _ct);

        var range = await _service.GetRangeAsync(null, new AdminHoroscopeRangeQuery { From = Day.AddDays(-1), To = Day }, _ct);

        Assert.Equal(2, range.Count);
        Assert.Equal((0, 0), (range[0].Complete, range[0].Published));
        Assert.Equal((12, 12), (range[1].Complete, range[1].Published));
    }

    [Fact]
    public async Task Monthly_is_stored_on_the_first_and_served_for_any_day_of_the_month()
    {
        await WriteAllAsync(new DateOnly(2026, 11, 17), HoroscopePeriod.Monthly);
        var month = await _service.PublishDayAsync(_adminId, null, HoroscopePeriod.Monthly, new DateOnly(2026, 11, 3), new(null), _ct);

        Assert.Equal(new DateOnly(2026, 11, 1), month.Date);
        var leo = Assert.Single(await _service.GetPublishedAsync(HoroscopePeriod.Monthly, new DailyHoroscopeQuery { Date = Day, Sign = ZodiacSign.Leo }, _ct));
        Assert.True(leo.Available);
        Assert.Equal(new DateOnly(2026, 11, 1), leo.Date);
        Assert.Equal("en Leo", leo.TextEn);

        // Periods are separate: the daily and yearly horoscopes are still unpublished.
        Assert.All(await _service.GetDailyAsync(new DailyHoroscopeQuery { Date = new DateOnly(2026, 11, 1) }, _ct), h => Assert.False(h.Available));
        Assert.All(await _service.GetPublishedAsync(HoroscopePeriod.Yearly, new DailyHoroscopeQuery { Date = Day }, _ct), h => Assert.False(h.Available));
    }

    [Fact]
    public async Task Yearly_defaults_to_this_year()
    {
        await WriteAllAsync(new DateOnly(2026, 1, 1), HoroscopePeriod.Yearly);
        await _service.PublishDayAsync(_adminId, null, HoroscopePeriod.Yearly, new DateOnly(2026, 6, 30), new(null), _ct);

        var year = await _service.GetPublishedAsync(HoroscopePeriod.Yearly, new DailyHoroscopeQuery(), _ct);

        Assert.All(year, h => Assert.True(h.Available));
        Assert.All(year, h => Assert.Equal(new DateOnly(2026, 1, 1), h.Date));
    }

    [Fact]
    public async Task Copy_previous_month_copies_from_last_month()
    {
        await WriteAllAsync(new DateOnly(2026, 10, 1), HoroscopePeriod.Monthly);

        var month = await _service.CopyPreviousDayAsync(_adminId, null, HoroscopePeriod.Monthly, new DateOnly(2026, 11, 1), _ct);

        Assert.Equal("en Aries", month.Signs[0].TextEn);
        await Assert.ThrowsAsync<ConflictException>(() =>
            _service.CopyPreviousDayAsync(_adminId, null, HoroscopePeriod.Yearly, new DateOnly(2026, 1, 1), _ct));
    }

    [Fact]
    public async Task Range_summarises_months_and_years()
    {
        await WriteAllAsync(new DateOnly(2026, 11, 1), HoroscopePeriod.Monthly);

        var months = await _service.GetRangeAsync(null,
            new AdminHoroscopeRangeQuery { Period = HoroscopePeriod.Monthly, From = new DateOnly(2026, 1, 1), To = new DateOnly(2026, 12, 31) }, _ct);
        var years = await _service.GetRangeAsync(null,
            new AdminHoroscopeRangeQuery { Period = HoroscopePeriod.Yearly, From = new DateOnly(2025, 1, 1), To = new DateOnly(2027, 12, 31) }, _ct);

        Assert.Equal(12, months.Count);
        Assert.Equal(new DateOnly(2026, 11, 1), months[10].Date);
        Assert.Equal(12, months[10].Complete);
        Assert.Equal([new DateOnly(2025, 1, 1), new DateOnly(2026, 1, 1), new DateOnly(2027, 1, 1)], years.Select(y => y.Date));
    }

    [Theory]
    [InlineData(HoroscopePeriod.Daily, "2026-01-01", "2026-03-04", true)]
    [InlineData(HoroscopePeriod.Daily, "2026-01-01", "2026-03-05", false)]
    [InlineData(HoroscopePeriod.Monthly, "2026-01-01", "2027-12-31", true)]
    [InlineData(HoroscopePeriod.Monthly, "2026-01-01", "2028-01-01", false)]
    [InlineData(HoroscopePeriod.Yearly, "2020-01-01", "2039-12-31", true)]
    [InlineData(HoroscopePeriod.Yearly, "2020-01-01", "2040-01-01", false)]
    public void Range_limit_depends_on_period(HoroscopePeriod period, string from, string to, bool valid)
    {
        var query = new AdminHoroscopeRangeQuery
        {
            Period = period,
            From = DateOnly.Parse(from, System.Globalization.CultureInfo.InvariantCulture),
            To = DateOnly.Parse(to, System.Globalization.CultureInfo.InvariantCulture),
        };

        Assert.Equal(valid, new AdminHoroscopeRangeQueryValidator().Validate(query).IsValid);
    }
}
