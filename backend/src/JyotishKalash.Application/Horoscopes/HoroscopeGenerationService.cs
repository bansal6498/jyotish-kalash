using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Astrology;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Application.Horoscopes;

/// <summary>What happened to one Rashi in a generation run.</summary>
public enum GenerationOutcome
{
    Published,
    NeedsReview,
    Skipped,
    Failed,
}

/// <summary>One Rashi's result.</summary>
public sealed record GenerationItem(ZodiacSign Rashi, GenerationOutcome Outcome, IReadOnlyList<string> Issues);

/// <summary>Result of generating one period.</summary>
public sealed record GenerationReport(HoroscopePeriod Period, DateOnly Start, string Generator, IReadOnlyList<GenerationItem> Items, string? Error)
{
    public int Count(GenerationOutcome outcome) => Items.Count(i => i.Outcome == outcome);
}

/// <summary>Stored with a generated horoscope: how it was made and what is still open.</summary>
/// <param name="Generator">Generator of the newest text (e.g. <c>chat-completions:model</c>, or <c>offline</c> for template text).</param>
/// <param name="UsageEn">Calls, tokens and time of the English text; null in records written before usage was kept.</param>
/// <param name="UsageHi">Same for Hindi.</param>
/// <param name="GeneratorEn">Generator of the English text when it differs from <paramref name="Generator"/> (kept from an earlier run).</param>
/// <param name="GeneratorHi">Same for Hindi.</param>
public sealed record GenerationRecord(
    string Generator,
    string RulesVersion,
    string StyleVersion,
    int AttemptsEn,
    int AttemptsHi,
    IReadOnlyList<QualityIssue> IssuesEn,
    IReadOnlyList<QualityIssue> IssuesHi,
    GenerationUsage? UsageEn = null,
    GenerationUsage? UsageHi = null,
    string? GeneratorEn = null,
    string? GeneratorHi = null)
{
    /// <summary>True when any language is template text from the offline writer: never to be published as written.</summary>
    public bool IsTemplate =>
        Generator == OfflineTextGenerator.ProviderName
        || GeneratorEn == OfflineTextGenerator.ProviderName
        || GeneratorHi == OfflineTextGenerator.ProviderName;
}

/// <summary>Options of one run.</summary>
/// <param name="Rashis">Rashis to write; null = all 12.</param>
/// <param name="Languages">Languages to (re)write; a Rashi without a row always gets both.</param>
/// <param name="Force">Rewrite generated entries that already exist (typed ones are never touched).</param>
public sealed record GenerationRequest(IReadOnlySet<ZodiacSign>? Rashis = null, IReadOnlySet<ContentLanguage>? Languages = null, bool Force = false);

/// <summary>The text generator produced no text (outage or unusable answers). Maps to 503; nothing was saved.</summary>
public sealed class ContentGenerationUnavailableException()
    : AppException(503, "horoscope.generator_unavailable", "The text service is not answering. Nothing was changed; please try again later.");

/// <summary>
/// Writes horoscopes for a period from the sky: fact sheets → writer → quality checks → <c>Horoscopes</c> rows.
/// Idempotent: existing rows are skipped unless forced, and rows typed in the admin panel are never overwritten.
/// Passing entries are published when the period's auto-publish setting allows; others are saved as NeedsReview.
/// </summary>
public sealed partial class HoroscopeGenerationService(
    IAppDbContext db,
    FactSheetService facts,
    HoroscopeWriter writer,
    TimeProvider timeProvider,
    IOptions<HoroscopeOptions> options,
    ILogger<HoroscopeGenerationService> logger)
{
    private static readonly IReadOnlySet<ContentLanguage> BothLanguages = new HashSet<ContentLanguage> { ContentLanguage.En, ContentLanguage.Hi };

    public bool WriterIsLive => writer.IsLive;

    /// <summary>Generates the period starting at <paramref name="start"/> (normalised to the period start).</summary>
    public async Task<GenerationReport> GenerateAsync(HoroscopePeriod period, DateOnly start, GenerationRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        start = HoroscopePeriods.Start(period, start);
        var astrologerId = await db.Astrologers.AsNoTracking().Where(a => a.IsActive).OrderBy(a => a.CreatedAt)
            .Select(a => (Guid?)a.Id).FirstOrDefaultAsync(cancellationToken);
        if (astrologerId is not { } astrologer)
        {
            return new GenerationReport(period, start, writer.GeneratorName, [], "No active astrologer.");
        }

        var rashis = request.Rashis ?? GocharaEngine.Rashis.ToHashSet();
        var existing = await db.Horoscopes
            .Where(h => h.AstrologerId == astrologer && h.Period == period && h.Date == start)
            .ToListAsync(cancellationToken);
        var todo = rashis.Order().Where(r => Wanted(existing.FirstOrDefault(h => h.Sign == r), request)).ToList();
        var items = rashis.Except(todo).Order().Select(r => new GenerationItem(r, GenerationOutcome.Skipped, [])).ToList();
        if (todo.Count == 0)
        {
            return new GenerationReport(period, start, writer.GeneratorName, items, null);
        }

        IReadOnlyList<HoroscopeFactSheet> sheets;
        try
        {
            sheets = await facts.BuildAsync(period, start, cancellationToken);
        }
        catch (SkyDataMissingException ex)
        {
            LogSkyMissing(ex, period, start);
            items.AddRange(todo.Select(r => new GenerationItem(r, GenerationOutcome.Failed, [ex.Message])));
            return new GenerationReport(period, start, writer.GeneratorName, items, ex.Message);
        }

        // Remedies already given this period, so each Rashi gets a different one: entries that stay as they are, then each
        // entry as it is written.
        var remedies = Remedies(existing.Where(h => !todo.Contains(h.Sign)));
        foreach (var rashi in todo)
        {
            var sheet = sheets.First(s => s.Rashi == rashi);
            var row = existing.FirstOrDefault(h => h.Sign == rashi);
            var languages = row is null ? BothLanguages : request.Languages ?? BothLanguages;
            items.Add(await WriteOneAsync(astrologer, sheet, row, languages, cancellationToken, remedies: remedies));
        }

        var report = new GenerationReport(period, start, writer.GeneratorName, items.OrderBy(i => i.Rashi).ToList(), null);
        var (published, review, skipped, failed) = (report.Count(GenerationOutcome.Published), report.Count(GenerationOutcome.NeedsReview), report.Count(GenerationOutcome.Skipped), report.Count(GenerationOutcome.Failed));
        LogGenerated(period, start, published, review, skipped, failed);
        return report;
    }

    /// <summary>Rewrites one entry (both languages), whoever wrote it, and leaves it for review; for the admin "regenerate" action.</summary>
    /// <exception cref="AstrologyUnavailableException">Sky data could not be fetched.</exception>
    /// <exception cref="ConflictException">The entry is published (unpublish it first), or it changed while it was being written.</exception>
    /// <exception cref="ContentGenerationUnavailableException">The text generator produced nothing; the entry is unchanged.</exception>
    public async Task<GenerationItem> RegenerateAsync(Guid astrologerId, Guid? adminId, HoroscopePeriod period, DateOnly start, ZodiacSign rashi, CancellationToken cancellationToken)
    {
        start = HoroscopePeriods.Start(period, start);
        var row = await db.Horoscopes.FirstOrDefaultAsync(
            h => h.AstrologerId == astrologerId && h.Period == period && h.Date == start && h.Sign == rashi, cancellationToken);
        if (row?.Status == HoroscopeStatus.Published)
        {
            // Regenerating would take a live text off the app until someone publishes again.
            throw new ConflictException("horoscope.published", "This horoscope is published. Unpublish it before writing it again.");
        }
        IReadOnlyList<HoroscopeFactSheet> sheets;
        try
        {
            sheets = await facts.BuildAsync(period, start, cancellationToken);
        }
        catch (SkyDataMissingException ex)
        {
            LogSkyMissing(ex, period, start);
            throw new AstrologyUnavailableException();
        }

        var others = await db.Horoscopes.AsNoTracking()
            .Where(h => h.AstrologerId == astrologerId && h.Period == period && h.Date == start && h.Sign != rashi)
            .ToListAsync(cancellationToken);
        var item = await WriteOneAsync(astrologerId, sheets.First(s => s.Rashi == rashi), row, BothLanguages, cancellationToken, publish: false, actorId: adminId, remedies: Remedies(others));
        return item.Outcome switch
        {
            GenerationOutcome.Failed => throw new ContentGenerationUnavailableException(),
            GenerationOutcome.Skipped => throw new ConflictException("horoscope.changed", "This horoscope was changed while it was being written. Reload and try again."),
            _ => item,
        };
    }

    /// <summary>
    /// Periods the schedule wants written on <paramref name="today"/>: the next days; this month (if it is missing, e.g. the
    /// app went live mid-month) and next month from the 20th; this year before the yearly window opens, and next year from
    /// 1 December. Existing entries are skipped, so listing a period that is already written costs one query.
    /// </summary>
    public IReadOnlyList<(HoroscopePeriod Period, DateOnly Start)> Due(DateOnly today)
    {
        var o = options.Value;
        var due = Enumerable.Range(0, o.DailyDaysAhead).Select(i => (HoroscopePeriod.Daily, today.AddDays(i))).ToList();
        due.Add((HoroscopePeriod.Monthly, HoroscopePeriods.Start(HoroscopePeriod.Monthly, today)));
        var yearlyWindowOpen = today.Month > o.YearlyFromMonth || (today.Month == o.YearlyFromMonth && today.Day >= o.YearlyFromDay);
        if (!yearlyWindowOpen)
        {
            due.Add((HoroscopePeriod.Yearly, HoroscopePeriods.Start(HoroscopePeriod.Yearly, today)));
        }

        if (today.Day >= o.MonthlyFromDay)
        {
            due.Add((HoroscopePeriod.Monthly, HoroscopePeriods.Shift(HoroscopePeriod.Monthly, today, 1)));
        }

        if (yearlyWindowOpen)
        {
            due.Add((HoroscopePeriod.Yearly, HoroscopePeriods.Shift(HoroscopePeriod.Yearly, today, 1)));
        }

        return due;
    }

    /// <summary>Recent entries of the same Rashi, period and language (newest first), for variety and the repetition check.</summary>
    public async Task<IReadOnlyList<HoroscopeContent>> RecentAsync(Guid astrologerId, HoroscopePeriod period, DateOnly before, ZodiacSign rashi, ContentLanguage language, CancellationToken cancellationToken)
    {
        var count = period switch
        {
            HoroscopePeriod.Daily => options.Value.RecentDailyEntries,
            HoroscopePeriod.Monthly => options.Value.RecentMonthlyEntries,
            _ => 2,
        };
        var rows = await db.Horoscopes.AsNoTracking()
            .Where(h => h.AstrologerId == astrologerId && h.Period == period && h.Sign == rashi && h.Date < before)
            .OrderByDescending(h => h.Date)
            .Take(count)
            .Select(h => new { h.ContentEnJson, h.ContentHiJson, h.TextEn, h.TextHi })
            .ToListAsync(cancellationToken);
        return rows
            .Select(r => Content(language == ContentLanguage.Hi ? r.ContentHiJson : r.ContentEnJson)
                ?? new HoroscopeContent { Overview = language == ContentLanguage.Hi ? r.TextHi : r.TextEn })
            .Where(c => c.Overview.Length > 0)
            .ToList();
    }

    public static HoroscopeContent? Content(string? json) => string.IsNullOrEmpty(json) ? null : AstroJson.Deserialize<HoroscopeContent>(json);

    /// <summary>A missing entry is written; a forced run rewrites generated entries, but never typed or published ones.</summary>
    private static bool Wanted(Horoscope? row, GenerationRequest request) =>
        row is null || (row.Source == HoroscopeSource.Generated && row.Status != HoroscopeStatus.Published && request.Force);

    private bool AutoPublish(HoroscopePeriod period) => period switch
    {
        HoroscopePeriod.Daily => options.Value.AutoPublishDaily,
        HoroscopePeriod.Monthly => options.Value.AutoPublishMonthly,
        _ => options.Value.AutoPublishYearly,
    };

    private async Task<GenerationItem> WriteOneAsync(
        Guid astrologerId,
        HoroscopeFactSheet sheet,
        Horoscope? row,
        IReadOnlySet<ContentLanguage> languages,
        CancellationToken cancellationToken,
        bool publish = true,
        Guid? actorId = null,
        Dictionary<ContentLanguage, List<string>>? remedies = null)
    {
        remedies ??= Remedies([]);
        var previous = row?.GenerationJson is { } g ? AstroJson.Deserialize<GenerationRecord>(g) : null;
        var en = languages.Contains(ContentLanguage.En)
            ? await writer.WriteAsync(sheet, ContentLanguage.En, await RecentAsync(astrologerId, sheet.Period, sheet.Start, sheet.Rashi, ContentLanguage.En, cancellationToken), cancellationToken, remedies[ContentLanguage.En])
            : Kept(row?.ContentEnJson, previous?.AttemptsEn, previous?.IssuesEn);
        var hi = languages.Contains(ContentLanguage.Hi)
            ? await writer.WriteAsync(sheet, ContentLanguage.Hi, await RecentAsync(astrologerId, sheet.Period, sheet.Start, sheet.Rashi, ContentLanguage.Hi, cancellationToken), cancellationToken, remedies[ContentLanguage.Hi])
            : Kept(row?.ContentHiJson, previous?.AttemptsHi, previous?.IssuesHi);
        AddRemedy(remedies, ContentLanguage.En, en.Content);
        AddRemedy(remedies, ContentLanguage.Hi, hi.Content);

        // The generator gave nothing usable for a language it was asked to write (outage, or no parsable JSON after every
        // rewrite). Save nothing: an empty row would block the next run, which retries missing entries.
        var empty = languages.Where(l => (l == ContentLanguage.En ? en : hi).Content is null).ToList();
        if (empty.Count > 0)
        {
            var reasons = (empty.Contains(ContentLanguage.En) ? en.Issues : hi.Issues).Select(i => i.Message).Distinct().ToList();
            LogNothingWritten(sheet.Rashi, sheet.Period, sheet.Start, string.Join(", ", empty));
            return new GenerationItem(sheet.Rashi, GenerationOutcome.Failed, ["No text was generated.", .. reasons]);
        }

        var passed = en.Passed && hi.Passed;
        var status = passed && publish && writer.IsLive && AutoPublish(sheet.Period) ? HoroscopeStatus.Published : HoroscopeStatus.NeedsReview;
        var now = timeProvider.GetUtcNow();
        var action = row is null ? HoroscopeVersionAction.Generated : HoroscopeVersionAction.Regenerated;
        if (row is null)
        {
            row = new Horoscope { AstrologerId = astrologerId, Date = sheet.Start, Period = sheet.Period, Sign = sheet.Rashi };
            db.Horoscopes.Add(row);
        }

        row.Source = HoroscopeSource.Generated;
        row.ContentEnJson = en.Content is null ? null : AstroJson.Serialize(en.Content);
        row.ContentHiJson = hi.Content is null ? null : AstroJson.Serialize(hi.Content);
        row.TextEn = en.Content?.ToPlainText() ?? string.Empty;
        row.TextHi = hi.Content?.ToPlainText() ?? string.Empty;
        row.FactSheetJson = AstroJson.Serialize(sheet);
        row.GenerationJson = AstroJson.Serialize(new GenerationRecord(
            writer.GeneratorName,
            sheet.RulesVersion,
            writer.Style.Version,
            en.Attempts,
            hi.Attempts,
            en.Issues,
            hi.Issues,
            en.Usage ?? previous?.UsageEn,
            hi.Usage ?? previous?.UsageHi,
            languages.Contains(ContentLanguage.En) ? null : previous?.GeneratorEn ?? previous?.Generator,
            languages.Contains(ContentLanguage.Hi) ? null : previous?.GeneratorHi ?? previous?.Generator));
        row.GeneratedAt = now;
        row.Status = status;
        row.PublishedAt = status == HoroscopeStatus.Published ? now : null;
        List<HoroscopeVersion> versions = [HoroscopeVersion.Of(row, action, actorId)];
        if (status == HoroscopeStatus.Published)
        {
            versions.Add(HoroscopeVersion.Of(row, HoroscopeVersionAction.Published, actorId));
        }

        db.HoroscopeVersions.AddRange(versions);

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex)
        {
            // Another instance wrote the same entry first, or someone changed it while this text was being written.
            // Forget this entry's changes, or every later save in the run would try (and fail) to write it again.
            db.Horoscopes.Entry(row).State = EntityState.Detached;
            versions.ForEach(v => db.HoroscopeVersions.Entry(v).State = EntityState.Detached);
            LogSaveConflict(ex, sheet.Rashi, sheet.Period, sheet.Start);
            return new GenerationItem(sheet.Rashi, GenerationOutcome.Skipped, ["Written by another run."]);
        }

        var issues = en.Issues.Select(i => $"en {i.Code}/{i.Section}: {i.Message}")
            .Concat(hi.Issues.Select(i => $"hi {i.Code}/{i.Section}: {i.Message}"))
            .ToList();
        if (status == HoroscopeStatus.NeedsReview && issues.Count > 0)
        {
            LogNeedsReview(sheet.Rashi, sheet.Period, sheet.Start, issues.Count);
        }

        return new GenerationItem(sheet.Rashi, status == HoroscopeStatus.Published ? GenerationOutcome.Published : GenerationOutcome.NeedsReview, issues);
    }

    /// <summary>Remedies of <paramref name="rows"/> per language (sectioned entries only; typed one-block texts have none).</summary>
    private static Dictionary<ContentLanguage, List<string>> Remedies(IEnumerable<Horoscope> rows)
    {
        var remedies = new Dictionary<ContentLanguage, List<string>> { [ContentLanguage.En] = [], [ContentLanguage.Hi] = [] };
        foreach (var row in rows)
        {
            AddRemedy(remedies, ContentLanguage.En, Content(row.ContentEnJson));
            AddRemedy(remedies, ContentLanguage.Hi, Content(row.ContentHiJson));
        }

        return remedies;
    }

    private static void AddRemedy(Dictionary<ContentLanguage, List<string>> remedies, ContentLanguage language, HoroscopeContent? content)
    {
        if (!string.IsNullOrWhiteSpace(content?.Remedy))
        {
            remedies[language].Add(content.Remedy);
        }
    }

    private static WriteResult Kept(string? json, int? attempts, IReadOnlyList<QualityIssue>? issues) =>
        new(Content(json), json is not null && (issues?.Count ?? 0) == 0, attempts ?? 0, issues ?? []);

    [LoggerMessage(Level = LogLevel.Error, Message = "Horoscopes {Period} {Start}: sky data missing; the job will retry")]
    private partial void LogSkyMissing(Exception exception, HoroscopePeriod period, DateOnly start);

    [LoggerMessage(Level = LogLevel.Information, Message = "Horoscopes {Period} {Start}: {Published} published, {NeedsReview} need review, {Skipped} skipped, {Failed} failed")]
    private partial void LogGenerated(HoroscopePeriod period, DateOnly start, int published, int needsReview, int skipped, int failed);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Horoscope {Rashi} {Period} {Start} saved for review with {Count} open issue(s)")]
    private partial void LogNeedsReview(ZodiacSign rashi, HoroscopePeriod period, DateOnly start, int count);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Horoscope {Rashi} {Period} {Start}: no text generated ({Languages}); nothing saved, the next run retries")]
    private partial void LogNothingWritten(ZodiacSign rashi, HoroscopePeriod period, DateOnly start, string languages);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Horoscope {Rashi} {Period} {Start} was written by another run")]
    private partial void LogSaveConflict(Exception exception, ZodiacSign rashi, HoroscopePeriod period, DateOnly start);
}
