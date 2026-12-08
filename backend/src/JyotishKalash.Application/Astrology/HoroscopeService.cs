using FluentValidation;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Domain.Astrologers;
using JyotishKalash.Domain.Auditing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Application.Astrology;

/// <summary>Start, previous and next of a horoscope period. Monthly ones are dated the 1st, yearly ones 1 January.</summary>
public static class HoroscopePeriods
{
    /// <summary>First day of the period that contains <paramref name="date"/>.</summary>
    public static DateOnly Start(HoroscopePeriod period, DateOnly date) => period switch
    {
        HoroscopePeriod.Monthly => new DateOnly(date.Year, date.Month, 1),
        HoroscopePeriod.Yearly => new DateOnly(date.Year, 1, 1),
        _ => date,
    };

    /// <summary>Start of the period <paramref name="count"/> periods after the one containing <paramref name="date"/>.</summary>
    public static DateOnly Shift(HoroscopePeriod period, DateOnly date, int count)
    {
        var start = Start(period, date);
        return period switch
        {
            HoroscopePeriod.Monthly => start.AddMonths(count),
            HoroscopePeriod.Yearly => start.AddYears(count),
            _ => start.AddDays(count),
        };
    }
}

// ---------- Public ----------

/// <summary>Horoscope query (daily, monthly or yearly).</summary>
public sealed record DailyHoroscopeQuery
{
    /// <summary>Local (IST) date; default today. For monthly and yearly, any date in the month or year.</summary>
    /// <example>2026-12-02</example>
    public DateOnly? Date { get; init; }

    /// <summary>One sign; default all 12.</summary>
    /// <example>leo</example>
    public ZodiacSign? Sign { get; init; }
}

public sealed class DailyHoroscopeQueryValidator : AbstractValidator<DailyHoroscopeQuery>
{
    public DailyHoroscopeQueryValidator() => RuleFor(x => x.Sign).IsInEnum();
}

/// <summary>A sign's horoscope for a day, month or year. <c>available</c> is false (texts null) until the astrologer publishes it: show "coming soon".</summary>
/// <param name="Date">Date; for monthly and yearly, the first day of the month or year.</param>
/// <param name="Sign">Moon sign.</param>
/// <param name="Available">Published and live.</param>
/// <param name="TextEn">English text.</param>
/// <param name="TextHi">Hindi text.</param>
/// <param name="PublishedAt">When it went live.</param>
public sealed record HoroscopeDto(DateOnly Date, ZodiacSign Sign, bool Available, string? TextEn, string? TextHi, DateTimeOffset? PublishedAt);

// ---------- Admin ----------

/// <summary>One sign on a day, for editing.</summary>
/// <param name="Sign">Sign.</param>
/// <param name="TextEn">English text (empty if not written).</param>
/// <param name="TextHi">Hindi text (empty if not written).</param>
/// <param name="Status">draft or published.</param>
/// <param name="PublishedAt">Go-live time; in the future means scheduled.</param>
/// <param name="UpdatedAt">Last saved; null if never saved.</param>
public sealed record AdminHoroscopeDto(ZodiacSign Sign, string TextEn, string TextHi, HoroscopeStatus Status, DateTimeOffset? PublishedAt, DateTimeOffset? UpdatedAt);

/// <summary>All 12 signs of a day, month or year.</summary>
/// <param name="Date">Date; for monthly and yearly, the first day of the month or year.</param>
/// <param name="Signs">12 signs, Aries first.</param>
public sealed record AdminHoroscopeDay(DateOnly Date, IReadOnlyList<AdminHoroscopeDto> Signs);

/// <summary>Calendar cell: one day, month or year.</summary>
/// <param name="Date">Date; for monthly and yearly, the first day of the month or year.</param>
/// <param name="Complete">Signs with both English and Hindi text (of 12).</param>
/// <param name="Published">Signs published (live or scheduled).</param>
/// <param name="PublishAt">Earliest go-live time among published signs.</param>
public sealed record AdminHoroscopeDaySummary(DateOnly Date, int Complete, int Published, DateTimeOffset? PublishAt);

/// <summary>Date range for the calendar: at most 62 days, 24 months or 20 years.</summary>
public sealed record AdminHoroscopeRangeQuery
{
    /// <summary>daily (default), monthly or yearly.</summary>
    /// <example>daily</example>
    public HoroscopePeriod Period { get; init; } = HoroscopePeriod.Daily;

    /// <example>2026-12-01</example>
    public DateOnly From { get; init; }

    /// <example>2026-12-31</example>
    public DateOnly To { get; init; }
}

public sealed class AdminHoroscopeRangeQueryValidator : AbstractValidator<AdminHoroscopeRangeQuery>
{
    public AdminHoroscopeRangeQueryValidator()
    {
        RuleFor(x => x.Period).IsInEnum();
        RuleFor(x => x.To).GreaterThanOrEqualTo(x => x.From);
        RuleFor(x => x).Must(x => PeriodCount(x) <= MaxPeriods(x.Period)).WithName("to")
            .WithMessage("Range can be at most 62 days, 24 months or 20 years.");
    }

    private static int MaxPeriods(HoroscopePeriod period) => period switch
    {
        HoroscopePeriod.Monthly => 24,
        HoroscopePeriod.Yearly => 20,
        _ => 63,
    };

    private static int PeriodCount(AdminHoroscopeRangeQuery x) => x.Period switch
    {
        HoroscopePeriod.Monthly => ((x.To.Year - x.From.Year) * 12) + x.To.Month - x.From.Month + 1,
        HoroscopePeriod.Yearly => x.To.Year - x.From.Year + 1,
        _ => x.To.DayNumber - x.From.DayNumber + 1,
    };
}

/// <summary>Save one sign's text. Saving a published horoscope keeps it published.</summary>
/// <param name="TextEn">English, up to 4000 characters.</param>
/// <param name="TextHi">Hindi, up to 4000 characters.</param>
public sealed record SaveHoroscopeRequest(string TextEn, string TextHi);

public sealed class SaveHoroscopeRequestValidator : AbstractValidator<SaveHoroscopeRequest>
{
    public const int MaxLength = 4000;

    public SaveHoroscopeRequestValidator()
    {
        RuleFor(x => x.TextEn).NotNull().MaximumLength(MaxLength);
        RuleFor(x => x.TextHi).NotNull().MaximumLength(MaxLength);
    }
}

/// <summary>Publish all 12 signs of a day, month or year.</summary>
/// <param name="PublishAt">Go-live time; null = now. A future time schedules it.</param>
public sealed record PublishHoroscopeDayRequest(DateTimeOffset? PublishAt);

public sealed class HoroscopeService(IAppDbContext db, TimeProvider timeProvider, IOptions<AstrologyOptions> options, IAuditLogger audit)
{
    private static readonly ZodiacSign[] AllSigns = Enum.GetValues<ZodiacSign>();

    /// <summary>Today in the home time zone (IST).</summary>
    public DateOnly Today()
    {
        var zone = TimeZoneInfo.FindSystemTimeZoneById(options.Value.HomeTimeZoneId);
        return DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(timeProvider.GetUtcNow(), zone).DateTime);
    }

    public Task<IReadOnlyList<HoroscopeDto>> GetDailyAsync(DailyHoroscopeQuery query, CancellationToken cancellationToken) =>
        GetPublishedAsync(HoroscopePeriod.Daily, query, cancellationToken);

    /// <summary>Live horoscopes of the day, month or year that contains the query date (default today).</summary>
    public async Task<IReadOnlyList<HoroscopeDto>> GetPublishedAsync(HoroscopePeriod period, DailyHoroscopeQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);
        EnsurePeriod(period);

        var date = HoroscopePeriods.Start(period, query.Date ?? Today());
        var now = timeProvider.GetUtcNow();
        var astrologerId = await db.Astrologers.AsNoTracking().Where(a => a.IsActive).OrderBy(a => a.CreatedAt)
            .Select(a => (Guid?)a.Id).FirstOrDefaultAsync(cancellationToken);

        var live = astrologerId is null
            ? []
            : await db.Horoscopes.AsNoTracking()
                .Where(h => h.AstrologerId == astrologerId && h.Date == date && h.Period == period
                    && h.Status == HoroscopeStatus.Published && h.PublishedAt <= now)
                .ToListAsync(cancellationToken);

        var signs = query.Sign is { } one ? [one] : AllSigns;
        return signs.Select(sign =>
        {
            var h = live.FirstOrDefault(x => x.Sign == sign);
            return h is null
                ? new HoroscopeDto(date, sign, false, null, null, null)
                : new HoroscopeDto(date, sign, true, h.TextEn, h.TextHi, h.PublishedAt);
        }).ToList();
    }

    // ---------- Admin ----------

    public async Task<IReadOnlyList<AdminHoroscopeDaySummary>> GetRangeAsync(Guid? astrologerId, AdminHoroscopeRangeQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var period = query.Period;
        EnsurePeriod(period);
        var from = HoroscopePeriods.Start(period, query.From);
        var astrologer = await ResolveAstrologerAsync(astrologerId, cancellationToken);
        var rows = await db.Horoscopes.AsNoTracking()
            .Where(h => h.AstrologerId == astrologer && h.Period == period && h.Date >= from && h.Date <= query.To)
            .Select(h => new { h.Date, h.TextEn, h.TextHi, h.Status, h.PublishedAt })
            .ToListAsync(cancellationToken);

        var starts = new List<DateOnly>();
        for (var date = from; date <= query.To; date = HoroscopePeriods.Shift(period, date, 1))
        {
            starts.Add(date);
        }

        return starts
            .Select(date =>
            {
                var day = rows.Where(r => r.Date == date).ToList();
                var published = day.Where(r => r.Status == HoroscopeStatus.Published).ToList();
                return new AdminHoroscopeDaySummary(
                    date,
                    day.Count(r => r.TextEn.Length > 0 && r.TextHi.Length > 0),
                    published.Count,
                    published.Count == 0 ? null : published.Min(r => r.PublishedAt));
            })
            .ToList();
    }

    public async Task<AdminHoroscopeDay> GetDayAsync(Guid? astrologerId, HoroscopePeriod period, DateOnly date, CancellationToken cancellationToken)
    {
        EnsurePeriod(period);
        date = HoroscopePeriods.Start(period, date);
        var astrologer = await ResolveAstrologerAsync(astrologerId, cancellationToken);
        return ToDay(date, await LoadDayAsync(astrologer, period, date, cancellationToken));
    }

    public async Task<AdminHoroscopeDto> SaveAsync(Guid adminId, Guid? astrologerId, HoroscopePeriod period, DateOnly date, ZodiacSign sign, SaveHoroscopeRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        EnsurePeriod(period);
        if (!Enum.IsDefined(sign))
        {
            throw new NotFoundException("Sign");
        }

        date = HoroscopePeriods.Start(period, date);
        var astrologer = await ResolveAstrologerAsync(astrologerId, cancellationToken);
        var horoscope = await db.Horoscopes.FirstOrDefaultAsync(
            h => h.AstrologerId == astrologer && h.Date == date && h.Sign == sign && h.Period == period, cancellationToken);
        if (horoscope is null)
        {
            horoscope = new Horoscope { AstrologerId = astrologer, Date = date, Period = period, Sign = sign };
            db.Horoscopes.Add(horoscope);
        }

        horoscope.TextEn = request.TextEn.Trim();
        horoscope.TextHi = request.TextHi.Trim();
        if (horoscope.Status == HoroscopeStatus.Published && (horoscope.TextEn.Length == 0 || horoscope.TextHi.Length == 0))
        {
            throw new ConflictException("horoscope.published_text_required", "A published horoscope needs both English and Hindi text. Unpublish the day first.");
        }

        audit.Record(ActorType.Admin, adminId, "horoscope.save", nameof(Horoscope), horoscope.Id.ToString(),
            new { period, date, sign, horoscope.Status });
        await db.SaveChangesAsync(cancellationToken);
        return ToDto(sign, horoscope);
    }

    /// <summary>Copies the previous day's (month's, year's) text into signs that have no text yet, as drafts.</summary>
    public async Task<AdminHoroscopeDay> CopyPreviousDayAsync(Guid adminId, Guid? astrologerId, HoroscopePeriod period, DateOnly date, CancellationToken cancellationToken)
    {
        EnsurePeriod(period);
        date = HoroscopePeriods.Start(period, date);
        var astrologer = await ResolveAstrologerAsync(astrologerId, cancellationToken);
        var previous = await LoadDayAsync(astrologer, period, HoroscopePeriods.Shift(period, date, -1), cancellationToken);
        if (previous.All(p => p.TextEn.Length == 0 && p.TextHi.Length == 0))
        {
            throw new ConflictException("horoscope.nothing_to_copy", "The previous period has no horoscopes to copy.");
        }

        var day = await LoadDayAsync(astrologer, period, date, cancellationToken);
        var copied = new List<ZodiacSign>();
        foreach (var source in previous.Where(p => p.TextEn.Length > 0 || p.TextHi.Length > 0))
        {
            var target = day.FirstOrDefault(h => h.Sign == source.Sign);
            if (target is { } t && (t.TextEn.Length > 0 || t.TextHi.Length > 0))
            {
                continue;
            }

            if (target is null)
            {
                target = new Horoscope { AstrologerId = astrologer, Date = date, Period = period, Sign = source.Sign };
                db.Horoscopes.Add(target);
                day.Add(target);
            }

            target.TextEn = source.TextEn;
            target.TextHi = source.TextHi;
            target.Status = HoroscopeStatus.Draft;
            target.PublishedAt = null;
            copied.Add(source.Sign);
        }

        audit.Record(ActorType.Admin, adminId, "horoscope.copy_previous", nameof(Horoscope), date.ToString("O", System.Globalization.CultureInfo.InvariantCulture), new { period, date, copied });
        await db.SaveChangesAsync(cancellationToken);
        return ToDay(date, day);
    }

    /// <summary>Publishes (or schedules) all 12 signs. Every sign needs English and Hindi text.</summary>
    public async Task<AdminHoroscopeDay> PublishDayAsync(Guid adminId, Guid? astrologerId, HoroscopePeriod period, DateOnly date, PublishHoroscopeDayRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        EnsurePeriod(period);
        date = HoroscopePeriods.Start(period, date);

        var astrologer = await ResolveAstrologerAsync(astrologerId, cancellationToken);
        var day = await LoadDayAsync(astrologer, period, date, cancellationToken);
        var missing = AllSigns.Where(s => day.FirstOrDefault(h => h.Sign == s) is not { TextEn.Length: > 0, TextHi.Length: > 0 }).ToList();
        if (missing.Count > 0)
        {
            var names = string.Join(", ", missing.Select(m => m.ToString()));
            throw new ConflictException("horoscope.incomplete", "Write English and Hindi text for all 12 signs before publishing.", $"Missing: {names}.");
        }

        var publishAt = request.PublishAt ?? timeProvider.GetUtcNow();
        foreach (var h in day)
        {
            h.Status = HoroscopeStatus.Published;
            h.PublishedAt = publishAt;
        }

        audit.Record(ActorType.Admin, adminId, "horoscope.publish", nameof(Horoscope), date.ToString("O", System.Globalization.CultureInfo.InvariantCulture), new { period, date, publishAt });
        await db.SaveChangesAsync(cancellationToken);
        return ToDay(date, day);
    }

    public async Task<AdminHoroscopeDay> UnpublishDayAsync(Guid adminId, Guid? astrologerId, HoroscopePeriod period, DateOnly date, CancellationToken cancellationToken)
    {
        EnsurePeriod(period);
        date = HoroscopePeriods.Start(period, date);
        var astrologer = await ResolveAstrologerAsync(astrologerId, cancellationToken);
        var day = await LoadDayAsync(astrologer, period, date, cancellationToken);
        foreach (var h in day)
        {
            h.Status = HoroscopeStatus.Draft;
            h.PublishedAt = null;
        }

        audit.Record(ActorType.Admin, adminId, "horoscope.unpublish", nameof(Horoscope), date.ToString("O", System.Globalization.CultureInfo.InvariantCulture), new { period, date });
        await db.SaveChangesAsync(cancellationToken);
        return ToDay(date, day);
    }

    private async Task<Guid> ResolveAstrologerAsync(Guid? astrologerId, CancellationToken cancellationToken)
    {
        var query = astrologerId is { } id
            ? db.Astrologers.AsNoTracking().Where(a => a.Id == id)
            : db.Astrologers.AsNoTracking().OrderBy(a => a.CreatedAt);
        return await query.Select(a => (Guid?)a.Id).FirstOrDefaultAsync(cancellationToken) ?? throw new NotFoundException(nameof(Astrologer));
    }

    private static void EnsurePeriod(HoroscopePeriod period)
    {
        if (!Enum.IsDefined(period))
        {
            throw new NotFoundException("Period");
        }
    }

    private Task<List<Horoscope>> LoadDayAsync(Guid astrologerId, HoroscopePeriod period, DateOnly date, CancellationToken cancellationToken) =>
        db.Horoscopes.Where(h => h.AstrologerId == astrologerId && h.Date == date && h.Period == period)
            .ToListAsync(cancellationToken);

    private static AdminHoroscopeDay ToDay(DateOnly date, List<Horoscope> rows) =>
        new(date, AllSigns.Select(s => ToDto(s, rows.FirstOrDefault(h => h.Sign == s))).ToList());

    private static AdminHoroscopeDto ToDto(ZodiacSign sign, Horoscope? h) =>
        h is null
            ? new AdminHoroscopeDto(sign, string.Empty, string.Empty, HoroscopeStatus.Draft, null, null)
            : new AdminHoroscopeDto(sign, h.TextEn, h.TextHi, h.Status, h.PublishedAt, h.UpdatedAt == default ? null : h.UpdatedAt);
}
