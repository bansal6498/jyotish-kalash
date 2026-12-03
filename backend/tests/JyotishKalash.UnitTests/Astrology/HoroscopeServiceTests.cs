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

    private async Task WriteAllAsync(DateOnly date)
    {
        foreach (var sign in Enum.GetValues<ZodiacSign>())
        {
            await _service.SaveAsync(_adminId, null, date, sign, new SaveHoroscopeRequest($"en {sign}", $"hi {sign}"), _ct);
        }
    }

    [Fact]
    public async Task Today_is_ist() => Assert.Equal(Day, _service.Today());

    [Fact]
    public async Task Day_always_has_12_signs()
    {
        await _service.SaveAsync(_adminId, null, Day, ZodiacSign.Leo, new SaveHoroscopeRequest("en", ""), _ct);

        var day = await _service.GetDayAsync(null, Day, _ct);

        Assert.Equal(12, day.Signs.Count);
        Assert.Equal("en", day.Signs[(int)ZodiacSign.Leo].TextEn);
        Assert.Equal(HoroscopeStatus.Draft, day.Signs[0].Status);
    }

    [Fact]
    public async Task Publish_needs_all_12_in_both_languages()
    {
        await WriteAllAsync(Day);
        await _service.SaveAsync(_adminId, null, Day, ZodiacSign.Pisces, new SaveHoroscopeRequest("en", " "), _ct);

        var ex = await Assert.ThrowsAsync<ConflictException>(() => _service.PublishDayAsync(_adminId, null, Day, new(null), _ct));
        Assert.Equal("horoscope.incomplete", ex.Code);
        Assert.Contains("Pisces", ex.Detail, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Draft_is_hidden_published_is_shown_in_both_languages()
    {
        await WriteAllAsync(Day);
        Assert.All(await _service.GetDailyAsync(new DailyHoroscopeQuery { Date = Day }, _ct), h => Assert.False(h.Available));

        await _service.PublishDayAsync(_adminId, null, Day, new(null), _ct);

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
        await _service.PublishDayAsync(_adminId, null, Day, new(_clock.GetUtcNow().AddHours(2)), _ct);

        Assert.False((await _service.GetDailyAsync(new DailyHoroscopeQuery { Date = Day }, _ct))[0].Available);
        _clock.Advance(TimeSpan.FromHours(2));
        Assert.True((await _service.GetDailyAsync(new DailyHoroscopeQuery { Date = Day }, _ct))[0].Available);
    }

    [Fact]
    public async Task Copy_previous_fills_only_empty_signs_as_drafts()
    {
        await WriteAllAsync(Day.AddDays(-1));
        await _service.PublishDayAsync(_adminId, null, Day.AddDays(-1), new(null), _ct);
        await _service.SaveAsync(_adminId, null, Day, ZodiacSign.Aries, new SaveHoroscopeRequest("mine", "मेरा"), _ct);

        var day = await _service.CopyPreviousDayAsync(_adminId, null, Day, _ct);

        Assert.Equal("mine", day.Signs[0].TextEn);
        Assert.Equal("en Taurus", day.Signs[1].TextEn);
        Assert.All(day.Signs, s => Assert.Equal(HoroscopeStatus.Draft, s.Status));
    }

    [Fact]
    public async Task Copy_previous_with_nothing_to_copy_conflicts() =>
        await Assert.ThrowsAsync<ConflictException>(() => _service.CopyPreviousDayAsync(_adminId, null, Day, _ct));

    [Fact]
    public async Task Unpublish_hides_again()
    {
        await WriteAllAsync(Day);
        await _service.PublishDayAsync(_adminId, null, Day, new(null), _ct);
        await _service.UnpublishDayAsync(_adminId, null, Day, _ct);

        Assert.All(await _service.GetDailyAsync(new DailyHoroscopeQuery { Date = Day }, _ct), h => Assert.False(h.Available));
    }

    [Fact]
    public async Task Range_summarises_days()
    {
        await WriteAllAsync(Day);
        await _service.PublishDayAsync(_adminId, null, Day, new(null), _ct);

        var range = await _service.GetRangeAsync(null, new AdminHoroscopeRangeQuery { From = Day.AddDays(-1), To = Day }, _ct);

        Assert.Equal(2, range.Count);
        Assert.Equal((0, 0), (range[0].Complete, range[0].Published));
        Assert.Equal((12, 12), (range[1].Complete, range[1].Published));
    }
}
