using FluentValidation;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Horoscopes;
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
/// <param name="ContentEn">English sections (overview, love, career, money, health, lucky number and colour, rating, remedy,
/// key dates, quarter highlights); null when the horoscope was typed as one text.</param>
/// <param name="ContentHi">Hindi sections; null when typed as one text.</param>
public sealed record HoroscopeDto(
    DateOnly Date,
    ZodiacSign Sign,
    bool Available,
    string? TextEn,
    string? TextHi,
    DateTimeOffset? PublishedAt,
    HoroscopeContent? ContentEn = null,
    HoroscopeContent? ContentHi = null);

// ---------- Admin ----------

/// <summary>One sign on a day, for editing.</summary>
/// <param name="Sign">Sign.</param>
/// <param name="TextEn">English text (empty if not written).</param>
/// <param name="TextHi">Hindi text (empty if not written).</param>
/// <param name="Status">draft, published or needsReview.</param>
/// <param name="PublishedAt">Go-live time; in the future means scheduled.</param>
/// <param name="UpdatedAt">Last saved; null if never saved.</param>
/// <param name="Source">manual (typed or approved by a person) or generated.</param>
/// <param name="ContentEn">English sections, when it has them.</param>
/// <param name="ContentHi">Hindi sections, when it has them.</param>
/// <param name="Issues">Generated: the quality checks a draft still fails ("en length/love: …").</param>
public sealed record AdminHoroscopeDto(
    ZodiacSign Sign,
    string TextEn,
    string TextHi,
    HoroscopeStatus Status,
    DateTimeOffset? PublishedAt,
    DateTimeOffset? UpdatedAt,
    HoroscopeSource Source = HoroscopeSource.Manual,
    HoroscopeContent? ContentEn = null,
    HoroscopeContent? ContentHi = null,
    IReadOnlyList<string>? Issues = null,
    string? Generator = null,
    bool IsTemplate = false);

/// <summary>One saved state of a sign's horoscope, newest first in lists.</summary>
/// <param name="Number">1 for the first version, counting up in the order the changes were saved.</param>
/// <param name="Action">What happened: Generated, Regenerated, Edited, Copied, Published or Unpublished.</param>
/// <param name="ActorId">The admin who did it; null for the automatic pipeline.</param>
/// <param name="Generator">For generated text, the generator (<c>offline</c> = template text, not AI).</param>
public sealed record AdminHoroscopeVersionDto(
    int Number,
    HoroscopeVersionAction Action,
    DateTimeOffset CreatedAt,
    Guid? ActorId,
    HoroscopeSource Source,
    HoroscopeStatus Status,
    DateTimeOffset? PublishedAt,
    string TextEn,
    string TextHi,
    HoroscopeContent? ContentEn,
    HoroscopeContent? ContentHi,
    string? Generator,
    bool IsTemplate);

/// <summary>All 12 signs of a day, month or year.</summary>
/// <param name="Date">Date; for monthly and yearly, the first day of the month or year.</param>
/// <param name="Signs">12 signs, Aries first.</param>
public sealed record AdminHoroscopeDay(DateOnly Date, IReadOnlyList<AdminHoroscopeDto> Signs);

/// <summary>Calendar cell: one day, month or year.</summary>
/// <param name="Date">Date; for monthly and yearly, the first day of the month or year.</param>
/// <param name="Complete">Signs with both English and Hindi text (of 12).</param>
/// <param name="Published">Signs published (live or scheduled).</param>
/// <param name="PublishAt">Earliest go-live time among published signs.</param>
/// <param name="NeedsReview">Generated signs waiting for a person.</param>
public sealed record AdminHoroscopeDaySummary(DateOnly Date, int Complete, int Published, DateTimeOffset? PublishAt, int NeedsReview = 0);

/// <summary>A generated horoscope waiting for review.</summary>
/// <param name="Period">daily, monthly or yearly.</param>
/// <param name="Date">Period start.</param>
/// <param name="Sign">Sign.</param>
/// <param name="GeneratedAt">When it was written.</param>
/// <param name="Issues">Checks it still fails; empty for a yearly entry waiting for approval.</param>
public sealed record AdminHoroscopeReviewItem(HoroscopePeriod Period, DateOnly Date, ZodiacSign Sign, DateTimeOffset? GeneratedAt, IReadOnlyList<string> Issues);

/// <summary>Review queue filter.</summary>
public sealed record AdminHoroscopeReviewQuery
{
    /// <summary>Only this period; default all.</summary>
    public HoroscopePeriod? Period { get; init; }

    /// <example>1</example>
    public int Page { get; init; } = 1;

    /// <example>20</example>
    public int PageSize { get; init; } = 20;
}

public sealed class AdminHoroscopeReviewQueryValidator : AbstractValidator<AdminHoroscopeReviewQuery>
{
    public AdminHoroscopeReviewQueryValidator()
    {
        RuleFor(x => x.Period).IsInEnum();
        RuleFor(x => x.Page).GreaterThanOrEqualTo(1);
        RuleFor(x => x.PageSize).InclusiveBetween(1, PageRequest.MaxPageSize);
    }
}

/// <summary>Edit a horoscope's sections (both languages) and optionally publish that sign. The entry then counts as
/// written by a person: the automatic job never overwrites it.</summary>
/// <param name="ContentEn">English sections.</param>
/// <param name="ContentHi">Hindi sections.</param>
/// <param name="Publish">Publish this sign now; false keeps it as a draft.</param>
public sealed record SaveHoroscopeContentRequest(HoroscopeContent ContentEn, HoroscopeContent ContentHi, bool Publish);

public sealed class SaveHoroscopeContentRequestValidator : AbstractValidator<SaveHoroscopeContentRequest>
{
    public SaveHoroscopeContentRequestValidator()
    {
        RuleFor(x => x.ContentEn).NotNull().SetValidator(new HoroscopeContentValidator());
        RuleFor(x => x.ContentHi).NotNull().SetValidator(new HoroscopeContentValidator());
    }
}

public sealed class HoroscopeContentValidator : AbstractValidator<HoroscopeContent>
{
    public const int SectionMaxLength = 3000;

    public HoroscopeContentValidator()
    {
        RuleFor(x => x.Overview).NotEmpty().MaximumLength(SectionMaxLength);
        RuleFor(x => x.Love).NotNull().MaximumLength(SectionMaxLength);
        RuleFor(x => x.Career).NotNull().MaximumLength(SectionMaxLength);
        RuleFor(x => x.Money).NotNull().MaximumLength(SectionMaxLength);
        RuleFor(x => x.Health).NotNull().MaximumLength(SectionMaxLength);
        RuleFor(x => x.Remedy).NotNull().MaximumLength(1000);
        RuleFor(x => x.LuckyNumber).InclusiveBetween(1, 99);
        RuleFor(x => x.LuckyColour).MaximumLength(40);
        RuleFor(x => x.Rating).InclusiveBetween(1, 5);
        RuleFor(x => x.KeyDates).Must(k => k is null || k.Count <= 20).WithMessage("At most 20 key dates.");
        RuleForEach(x => x.KeyDates).ChildRules(k => k.RuleFor(d => d.Note).NotEmpty().MaximumLength(500));
        RuleFor(x => x.QuarterHighlights).Must(q => q is null || q.Count <= 4).WithMessage("At most 4 quarter highlights.");
        RuleForEach(x => x.QuarterHighlights).NotEmpty().MaximumLength(SectionMaxLength);
    }
}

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
/// <param name="TextEn">English, up to 12000 characters.</param>
/// <param name="TextHi">Hindi, up to 12000 characters.</param>
public sealed record SaveHoroscopeRequest(string TextEn, string TextHi);

public sealed class SaveHoroscopeRequestValidator : AbstractValidator<SaveHoroscopeRequest>
{
    /// <summary>Room for a generated yearly horoscope edited as plain text.</summary>
    public const int MaxLength = 12000;

    public SaveHoroscopeRequestValidator()
    {
        RuleFor(x => x.TextEn).NotNull().MaximumLength(MaxLength);
        RuleFor(x => x.TextHi).NotNull().MaximumLength(MaxLength);
    }
}

/// <summary>Publish all 12 signs of a day, month or year.</summary>
/// <param name="PublishAt">Go-live time; null = now. A future time schedules it.</param>
public sealed record PublishHoroscopeDayRequest(DateTimeOffset? PublishAt);

public sealed class PublishHoroscopeDayRequestValidator : AbstractValidator<PublishHoroscopeDayRequest>
{
    public PublishHoroscopeDayRequestValidator(TimeProvider timeProvider)
    {
        ArgumentNullException.ThrowIfNull(timeProvider);
        RuleFor(x => x.PublishAt)
            .Must(at => at is null || (at >= timeProvider.GetUtcNow().AddDays(-7) && at <= timeProvider.GetUtcNow().AddYears(2)))
            .WithMessage("Pick a publish time within the next two years.");
    }
}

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
                : new HoroscopeDto(date, sign, true, h.TextEn, h.TextHi, h.PublishedAt,
                    HoroscopeGenerationService.Content(h.ContentEnJson), HoroscopeGenerationService.Content(h.ContentHiJson));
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
                    published.Count == 0 ? null : published.Min(r => r.PublishedAt),
                    day.Count(r => r.Status == HoroscopeStatus.NeedsReview));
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
        if (horoscope.Source == HoroscopeSource.Generated || horoscope.ContentEnJson is not null)
        {
            // Edited as one text: the sections no longer match, and the job must not overwrite a person's edit.
            horoscope.Source = HoroscopeSource.Manual;
            horoscope.ContentEnJson = null;
            horoscope.ContentHiJson = null;
        }

        if (horoscope.Status == HoroscopeStatus.Published && (horoscope.TextEn.Length == 0 || horoscope.TextHi.Length == 0))
        {
            throw new ConflictException("horoscope.published_text_required", "A published horoscope needs both English and Hindi text. Unpublish the day first.");
        }

        audit.Record(ActorType.Admin, adminId, "horoscope.save", nameof(Horoscope), horoscope.Id.ToString(),
            new { period, date, sign, horoscope.Status });
        db.HoroscopeVersions.Add(HoroscopeVersion.Of(horoscope, HoroscopeVersionAction.Edited, adminId));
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
            db.HoroscopeVersions.Add(HoroscopeVersion.Of(target, HoroscopeVersionAction.Copied, adminId));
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

        var templates = day.Where(IsTemplate).Select(h => h.Sign).Order().ToList();
        if (templates.Count > 0)
        {
            var names = string.Join(", ", templates.Select(m => m.ToString()));
            throw new ConflictException("horoscope.template_text", "Some signs still have template text, not AI-written text. Edit or regenerate them before publishing.", $"Template text: {names}.");
        }

        var publishAt = request.PublishAt ?? timeProvider.GetUtcNow();
        foreach (var h in day)
        {
            h.Status = HoroscopeStatus.Published;
            h.PublishedAt = publishAt;
            db.HoroscopeVersions.Add(HoroscopeVersion.Of(h, HoroscopeVersionAction.Published, adminId));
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
            var wasPublished = h.Status == HoroscopeStatus.Published;
            h.Status = HoroscopeStatus.Draft;
            h.PublishedAt = null;
            if (wasPublished)
            {
                db.HoroscopeVersions.Add(HoroscopeVersion.Of(h, HoroscopeVersionAction.Unpublished, adminId));
            }
        }

        audit.Record(ActorType.Admin, adminId, "horoscope.unpublish", nameof(Horoscope), date.ToString("O", System.Globalization.CultureInfo.InvariantCulture), new { period, date });
        await db.SaveChangesAsync(cancellationToken);
        return ToDay(date, day);
    }

    /// <summary>Generated horoscopes waiting for a person, oldest period first.</summary>
    public async Task<PagedResult<AdminHoroscopeReviewItem>> GetReviewQueueAsync(Guid? astrologerId, AdminHoroscopeReviewQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);
        var astrologer = await ResolveAstrologerAsync(astrologerId, cancellationToken);
        var rows = db.Horoscopes.AsNoTracking()
            .Where(h => h.AstrologerId == astrologer && h.Status == HoroscopeStatus.NeedsReview && (query.Period == null || h.Period == query.Period));
        var total = await rows.CountAsync(cancellationToken);
        var page = await rows.OrderBy(h => h.Date).ThenBy(h => h.Period).ThenBy(h => h.Sign)
            .Skip((query.Page - 1) * query.PageSize).Take(query.PageSize)
            .ToListAsync(cancellationToken);
        return new PagedResult<AdminHoroscopeReviewItem>(
            page.Select(h => new AdminHoroscopeReviewItem(h.Period, h.Date, h.Sign, h.GeneratedAt, Issues(h))).ToList(),
            query.Page,
            query.PageSize,
            total);
    }

    /// <summary>One sign of a day, month or year.</summary>
    public async Task<AdminHoroscopeDto> GetOneAsync(Guid? astrologerId, HoroscopePeriod period, DateOnly date, ZodiacSign sign, CancellationToken cancellationToken)
    {
        EnsurePeriod(period);
        date = HoroscopePeriods.Start(period, date);
        var astrologer = await ResolveAstrologerAsync(astrologerId, cancellationToken);
        var row = await db.Horoscopes.AsNoTracking()
            .FirstOrDefaultAsync(h => h.AstrologerId == astrologer && h.Date == date && h.Sign == sign && h.Period == period, cancellationToken);
        return ToDto(sign, row);
    }

    /// <summary>Saves edited sections (both languages) and optionally publishes the sign. Audited.</summary>
    public async Task<AdminHoroscopeDto> SaveContentAsync(Guid adminId, Guid? astrologerId, HoroscopePeriod period, DateOnly date, ZodiacSign sign, SaveHoroscopeContentRequest request, CancellationToken cancellationToken)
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

        horoscope.Source = HoroscopeSource.Manual;
        horoscope.ContentEnJson = AstroJson.Serialize(request.ContentEn);
        horoscope.ContentHiJson = AstroJson.Serialize(request.ContentHi);
        horoscope.TextEn = request.ContentEn.ToPlainText();
        horoscope.TextHi = request.ContentHi.ToPlainText();
        if (request.Publish)
        {
            horoscope.Status = HoroscopeStatus.Published;
            horoscope.PublishedAt = timeProvider.GetUtcNow();
        }
        else if (horoscope.Status == HoroscopeStatus.NeedsReview)
        {
            horoscope.Status = HoroscopeStatus.Draft;
        }

        audit.Record(ActorType.Admin, adminId, request.Publish ? "horoscope.content_publish" : "horoscope.content_save", nameof(Horoscope), horoscope.Id.ToString(),
            new { period, date, sign, horoscope.Status });
        db.HoroscopeVersions.Add(HoroscopeVersion.Of(horoscope, HoroscopeVersionAction.Edited, adminId));
        if (request.Publish)
        {
            db.HoroscopeVersions.Add(HoroscopeVersion.Of(horoscope, HoroscopeVersionAction.Published, adminId));
        }

        await db.SaveChangesAsync(cancellationToken);
        return ToDto(sign, horoscope);
    }

    /// <summary>Every saved state of one sign's horoscope, newest first: generated text, edits, regenerations, publishing.</summary>
    public async Task<IReadOnlyList<AdminHoroscopeVersionDto>> GetVersionsAsync(Guid? astrologerId, HoroscopePeriod period, DateOnly date, ZodiacSign sign, CancellationToken cancellationToken)
    {
        EnsurePeriod(period);
        date = HoroscopePeriods.Start(period, date);
        var astrologer = await ResolveAstrologerAsync(astrologerId, cancellationToken);
        var id = await db.Horoscopes.AsNoTracking()
            .Where(h => h.AstrologerId == astrologer && h.Date == date && h.Sign == sign && h.Period == period)
            .Select(h => (Guid?)h.Id)
            .FirstOrDefaultAsync(cancellationToken);
        if (id is null)
        {
            return [];
        }

        var versions = await db.HoroscopeVersions.AsNoTracking().Where(v => v.HoroscopeId == id)
            .OrderByDescending(v => v.Number)
            .ToListAsync(cancellationToken);
        return versions
            .Select(v =>
            {
                var record = v.GenerationJson is null ? null : AstroJson.Deserialize<GenerationRecord>(v.GenerationJson);
                return new AdminHoroscopeVersionDto(
                    v.Number, v.Action, v.CreatedAt, v.ActorId, v.Source, v.Status, v.PublishedAt, v.TextEn, v.TextHi,
                    HoroscopeGenerationService.Content(v.ContentEnJson), HoroscopeGenerationService.Content(v.ContentHiJson),
                    v.Source == HoroscopeSource.Generated ? record?.Generator : null,
                    v.Source == HoroscopeSource.Generated && record?.IsTemplate == true);
            })
            .ToList();
    }

    /// <summary>Records an admin's regenerate request (the generation service does the writing).</summary>
    public async Task<Guid> AuditRegenerateAsync(Guid adminId, Guid? astrologerId, HoroscopePeriod period, DateOnly date, ZodiacSign sign, CancellationToken cancellationToken)
    {
        EnsurePeriod(period);
        var astrologer = await ResolveAstrologerAsync(astrologerId, cancellationToken);
        audit.Record(ActorType.Admin, adminId, "horoscope.regenerate", nameof(Horoscope), $"{period}:{HoroscopePeriods.Start(period, date):yyyy-MM-dd}:{sign}",
            new { period, date = HoroscopePeriods.Start(period, date), sign });
        await db.SaveChangesAsync(cancellationToken);
        return astrologer;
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
            : new AdminHoroscopeDto(sign, h.TextEn, h.TextHi, h.Status, h.PublishedAt, h.UpdatedAt == default ? null : h.UpdatedAt,
                h.Source, HoroscopeGenerationService.Content(h.ContentEnJson), HoroscopeGenerationService.Content(h.ContentHiJson), Issues(h),
                h.Source == HoroscopeSource.Generated ? Record(h)?.Generator : null, IsTemplate(h));

    private static GenerationRecord? Record(Horoscope h) => h.GenerationJson is null ? null : AstroJson.Deserialize<GenerationRecord>(h.GenerationJson);

    /// <summary>Generated by the offline template writer and not edited since: must not be published as is.</summary>
    private static bool IsTemplate(Horoscope h) => h.Source == HoroscopeSource.Generated && Record(h)?.IsTemplate == true;

    private static List<string> Issues(Horoscope h)
    {
        if (h.Status != HoroscopeStatus.NeedsReview || h.GenerationJson is null)
        {
            return [];
        }

        var record = AstroJson.Deserialize<GenerationRecord>(h.GenerationJson);
        return record.IssuesEn.Select(i => $"en {i.Code}/{i.Section}: {i.Message}")
            .Concat(record.IssuesHi.Select(i => $"hi {i.Code}/{i.Section}: {i.Message}"))
            .ToList();
    }
}
