using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Horoscopes;
using JyotishKalash.Domain.Astrologers;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Infrastructure.Persistence;
using JyotishKalash.UnitTests.Astrology;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;

namespace JyotishKalash.UnitTests.Horoscopes;

public sealed class HoroscopeGenerationTests
{
    private static readonly DateOnly Day = new(2026, 12, 10);

    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;
    private readonly FakeTimeProvider _clock = TestDb.Clock();
    private readonly AppDbContext _db;
    private readonly FakeAstrologyProvider _provider = new() { SkyModel = _ => SkyBuilder.Planets() };
    private readonly Guid _astrologerId;
    private readonly Guid _adminId = Guid.NewGuid();

    public HoroscopeGenerationTests()
    {
        _db = TestDb.Create(_clock);
        var astrologer = new Astrologer { DisplayNameEn = "A", DisplayNameHi = "ए" };
        _db.Astrologers.Add(astrologer);
        _db.SaveChanges();
        _astrologerId = astrologer.Id;
    }

    /// <summary>The template writer, reported as live or not (only a live writer may auto-publish).</summary>
    private sealed class TemplateGenerator(bool live, TokenUsage? usage = null) : ITextGenerator
    {
        private readonly OfflineTextGenerator _inner = new();

        public int Calls { get; private set; }

        public List<TextGenerationRequest> Requests { get; } = [];

        public string Name => live ? "test-live" : OfflineTextGenerator.ProviderName;

        public bool IsLive => live;

        public async Task<TextGenerationResult> GenerateAsync(TextGenerationRequest request, CancellationToken cancellationToken)
        {
            Calls++;
            Requests.Add(request);
            var result = await _inner.GenerateAsync(request, cancellationToken);
            return result with { Usage = usage };
        }
    }

    private HoroscopeGenerationService Service(ITextGenerator generator, HoroscopeOptions? options = null)
    {
        var o = Options.Create(options ?? new HoroscopeOptions());
        var sky = new SkyDataService(_db, _provider, _clock, o, NullLogger<SkyDataService>.Instance);
        var panchang = new PanchangService(_db, _provider, _clock, Options.Create(new AstrologyOptions()), new PanchangMissGate(), NullLogger<PanchangService>.Instance);
        var facts = new FactSheetService(sky, panchang, _provider, o, NullLogger<FactSheetService>.Instance);
        var writer = new HoroscopeWriter(generator, o, NullLogger<HoroscopeWriter>.Instance);
        return new HoroscopeGenerationService(_db, facts, writer, _clock, o, NullLogger<HoroscopeGenerationService>.Instance);
    }

    private HoroscopeService Horoscopes() =>
        new(_db, _clock, Options.Create(new AstrologyOptions()), new AuditLogger(_db, _clock));

    [Fact]
    public async Task Default_is_review_even_for_a_live_writer()
    {
        var report = await Service(new TemplateGenerator(live: true)).GenerateAsync(HoroscopePeriod.Daily, Day, new(), _ct);

        Assert.Equal(12, report.Count(GenerationOutcome.NeedsReview));
        Assert.All(await _db.Horoscopes.ToListAsync(_ct), h => Assert.Equal((HoroscopeStatus.NeedsReview, (DateTimeOffset?)null), (h.Status, h.PublishedAt)));
        Assert.False(Assert.Single(await Horoscopes().GetDailyAsync(new DailyHoroscopeQuery { Date = Day, Sign = ZodiacSign.Leo }, _ct)).Available);
    }

    [Fact]
    public async Task Reviewed_day_is_published_from_the_admin_panel()
    {
        await Service(new TemplateGenerator(live: true)).GenerateAsync(HoroscopePeriod.Daily, Day, new(), _ct);
        var day = await Horoscopes().GetDayAsync(null, HoroscopePeriod.Daily, Day, _ct);
        Assert.All(day.Signs, s => Assert.Equal((HoroscopeSource.Generated, HoroscopeStatus.NeedsReview), (s.Source, s.Status)));

        await Horoscopes().PublishDayAsync(_adminId, null, HoroscopePeriod.Daily, Day, new(null), _ct);

        var leo = Assert.Single(await Horoscopes().GetDailyAsync(new DailyHoroscopeQuery { Date = Day, Sign = ZodiacSign.Leo }, _ct));
        Assert.True(leo.Available);
        Assert.NotNull(leo.ContentHi);
        Assert.Equal(0, (await Horoscopes().GetReviewQueueAsync(null, new AdminHoroscopeReviewQuery(), _ct)).TotalCount);
    }

    [Fact]
    public async Task With_auto_publish_a_live_writer_publishes_passing_daily_entries_for_all_12()
    {
        var report = await Service(new TemplateGenerator(live: true), new HoroscopeOptions { AutoPublishDaily = true }).GenerateAsync(HoroscopePeriod.Daily, Day, new(), _ct);

        Assert.Null(report.Error);
        Assert.Equal(12, report.Count(GenerationOutcome.Published));
        var rows = await _db.Horoscopes.ToListAsync(_ct);
        Assert.Equal(12, rows.Count);
        Assert.All(rows, h =>
        {
            Assert.Equal(HoroscopeSource.Generated, h.Source);
            Assert.Equal(HoroscopeStatus.Published, h.Status);
            Assert.NotNull(h.PublishedAt);
            Assert.NotNull(h.ContentEnJson);
            Assert.NotNull(h.ContentHiJson);
            Assert.NotNull(h.FactSheetJson);
            Assert.False(string.IsNullOrWhiteSpace(h.TextEn));
            Assert.False(string.IsNullOrWhiteSpace(h.TextHi));
        });

        var leo = Assert.Single(await Horoscopes().GetDailyAsync(new DailyHoroscopeQuery { Date = Day, Sign = ZodiacSign.Leo }, _ct));
        Assert.True(leo.Available);
        Assert.NotNull(leo.ContentEn);
        Assert.NotNull(leo.ContentHi);
    }

    [Fact]
    public async Task Offline_writer_never_publishes()
    {
        var report = await Service(new TemplateGenerator(live: false), new HoroscopeOptions { AutoPublishDaily = true }).GenerateAsync(HoroscopePeriod.Daily, Day, new(), _ct);

        Assert.Equal(12, report.Count(GenerationOutcome.NeedsReview));
        Assert.All(await _db.Horoscopes.ToListAsync(_ct), h => Assert.Equal(HoroscopeStatus.NeedsReview, h.Status));
    }

    [Fact]
    public async Task Yearly_always_needs_review()
    {
        var report = await Service(new TemplateGenerator(live: true), new HoroscopeOptions { AutoPublishDaily = true, AutoPublishMonthly = true }).GenerateAsync(HoroscopePeriod.Yearly, new DateOnly(2027, 5, 9), new(new HashSet<ZodiacSign> { ZodiacSign.Leo }), _ct);

        var item = Assert.Single(report.Items);
        Assert.Equal(GenerationOutcome.NeedsReview, item.Outcome);
        var row = await _db.Horoscopes.SingleAsync(_ct);
        Assert.Equal((HoroscopePeriod.Yearly, new DateOnly(2027, 1, 1), HoroscopeStatus.NeedsReview), (row.Period, row.Date, row.Status));
        Assert.Null(row.PublishedAt);
    }

    [Fact]
    public async Task Second_run_skips_existing_entries()
    {
        var generator = new TemplateGenerator(live: true);
        var service = Service(generator);
        await service.GenerateAsync(HoroscopePeriod.Daily, Day, new(), _ct);
        var calls = generator.Calls;

        var again = await service.GenerateAsync(HoroscopePeriod.Daily, Day, new(), _ct);

        Assert.Equal(12, again.Count(GenerationOutcome.Skipped));
        Assert.Equal(calls, generator.Calls);
        Assert.Equal(12, await _db.Horoscopes.CountAsync(_ct));
    }

    [Fact]
    public async Task Typed_entries_are_never_overwritten_even_with_force()
    {
        await Horoscopes().SaveAsync(_adminId, null, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, new SaveHoroscopeRequest("typed en", "typed hi"), _ct);

        var report = await Service(new TemplateGenerator(live: true)).GenerateAsync(HoroscopePeriod.Daily, Day, new(Force: true), _ct);

        Assert.Equal(GenerationOutcome.Skipped, report.Items.Single(i => i.Rashi == ZodiacSign.Leo).Outcome);
        Assert.Equal(11, report.Count(GenerationOutcome.NeedsReview));
        var leo = await _db.Horoscopes.SingleAsync(h => h.Sign == ZodiacSign.Leo, _ct);
        Assert.Equal(("typed en", "typed hi", HoroscopeSource.Manual), (leo.TextEn, leo.TextHi, leo.Source));
        Assert.Null(leo.ContentEnJson);
    }

    [Fact]
    public async Task Force_rewrites_only_the_asked_language()
    {
        var service = Service(new TemplateGenerator(live: true));
        var only = new HashSet<ZodiacSign> { ZodiacSign.Leo };
        await service.GenerateAsync(HoroscopePeriod.Daily, Day, new(only), _ct);
        var before = await _db.Horoscopes.AsNoTracking().SingleAsync(_ct);

        var report = await service.GenerateAsync(HoroscopePeriod.Daily, Day, new(only, new HashSet<ContentLanguage> { ContentLanguage.En }, Force: true), _ct);

        Assert.NotEqual(GenerationOutcome.Skipped, Assert.Single(report.Items).Outcome);
        var after = await _db.Horoscopes.AsNoTracking().SingleAsync(_ct);
        Assert.Equal(before.ContentHiJson, after.ContentHiJson);
        Assert.Equal(before.TextHi, after.TextHi);
    }

    [Fact]
    public async Task Missing_sky_data_fails_the_run_without_saving()
    {
        _provider.Down = true;

        var report = await Service(new TemplateGenerator(live: true)).GenerateAsync(HoroscopePeriod.Daily, Day, new(), _ct);

        Assert.NotNull(report.Error);
        Assert.Equal(12, report.Count(GenerationOutcome.Failed));
        Assert.Empty(await _db.Horoscopes.ToListAsync(_ct));
    }

    [Fact]
    public async Task Regenerate_rewrites_a_typed_entry_and_leaves_it_for_review()
    {
        await Horoscopes().SaveAsync(_adminId, null, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, new SaveHoroscopeRequest("typed en", "typed hi"), _ct);

        var item = await Service(new TemplateGenerator(live: true)).RegenerateAsync(_astrologerId, _adminId, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, _ct);

        Assert.Equal(GenerationOutcome.NeedsReview, item.Outcome);
        var leo = await _db.Horoscopes.SingleAsync(_ct);
        Assert.Equal((HoroscopeSource.Generated, HoroscopeStatus.NeedsReview), (leo.Source, leo.Status));
        Assert.NotEqual("typed en", leo.TextEn);
    }

    [Fact]
    public async Task Regenerate_without_sky_data_is_unavailable()
    {
        _provider.Down = true;

        await Assert.ThrowsAsync<AstrologyUnavailableException>(() =>
            Service(new TemplateGenerator(live: true)).RegenerateAsync(_astrologerId, _adminId, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, _ct));
    }

    [Theory]
    [InlineData("2026-11-10", "daily:2026-11-10,daily:2026-11-11,daily:2026-11-12,monthly:2026-11-01,yearly:2026-01-01")]
    [InlineData("2026-11-20", "daily:2026-11-20,daily:2026-11-21,daily:2026-11-22,monthly:2026-11-01,yearly:2026-01-01,monthly:2026-12-01")]
    [InlineData("2026-12-01", "daily:2026-12-01,daily:2026-12-02,daily:2026-12-03,monthly:2026-12-01,yearly:2027-01-01")]
    [InlineData("2026-12-09", "daily:2026-12-09,daily:2026-12-10,daily:2026-12-11,monthly:2026-12-01,yearly:2027-01-01")]
    [InlineData("2026-12-31", "daily:2026-12-31,daily:2027-01-01,daily:2027-01-02,monthly:2026-12-01,monthly:2027-01-01,yearly:2027-01-01")]
    public void Due_follows_the_schedule(string today, string expected)
    {
        var due = Service(new TemplateGenerator(live: true)).Due(DateOnly.Parse(today, System.Globalization.CultureInfo.InvariantCulture));

        Assert.Equal(expected, string.Join(',', due.Select(d => $"{d.Period.ToString().ToLowerInvariant()}:{d.Start:yyyy-MM-dd}")));
    }

    [Fact]
    public async Task Review_queue_lists_entries_waiting_for_a_person()
    {
        await Service(new TemplateGenerator(live: false)).GenerateAsync(HoroscopePeriod.Daily, Day, new(new HashSet<ZodiacSign> { ZodiacSign.Leo, ZodiacSign.Aries }), _ct);

        var queue = await Horoscopes().GetReviewQueueAsync(null, new AdminHoroscopeReviewQuery(), _ct);
        var monthly = await Horoscopes().GetReviewQueueAsync(null, new AdminHoroscopeReviewQuery { Period = HoroscopePeriod.Monthly }, _ct);

        Assert.Equal(2, queue.TotalCount);
        Assert.Equal([ZodiacSign.Aries, ZodiacSign.Leo], queue.Items.Select(i => i.Sign));
        Assert.Equal(0, monthly.TotalCount);
    }

    [Fact]
    public async Task Saving_content_makes_it_manual_publishes_and_audits()
    {
        await Service(new TemplateGenerator(live: false)).GenerateAsync(HoroscopePeriod.Daily, Day, new(new HashSet<ZodiacSign> { ZodiacSign.Leo }), _ct);
        var generated = await Horoscopes().GetOneAsync(null, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, _ct);
        Assert.Equal(HoroscopeSource.Generated, generated.Source);
        var edited = generated.ContentEn! with { Overview = "Edited by the astrologer. " + generated.ContentEn!.Overview };

        var saved = await Horoscopes().SaveContentAsync(_adminId, null, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, new SaveHoroscopeContentRequest(edited, generated.ContentHi!, Publish: true), _ct);

        Assert.Equal((HoroscopeSource.Manual, HoroscopeStatus.Published), (saved.Source, saved.Status));
        Assert.StartsWith("Edited by the astrologer.", saved.ContentEn!.Overview, StringComparison.Ordinal);
        Assert.Single(_db.AuditLogs, a => a.Action == "horoscope.content_publish");
        Assert.Equal(0, (await Horoscopes().GetReviewQueueAsync(null, new AdminHoroscopeReviewQuery(), _ct)).TotalCount);

        // A typed entry is now protected from the scheduler.
        var report = await Service(new TemplateGenerator(live: true)).GenerateAsync(HoroscopePeriod.Daily, Day, new(new HashSet<ZodiacSign> { ZodiacSign.Leo }, Force: true), _ct);
        Assert.Equal(GenerationOutcome.Skipped, Assert.Single(report.Items).Outcome);
    }

    [Fact]
    public async Task Saving_content_without_publish_moves_review_to_draft()
    {
        await Service(new TemplateGenerator(live: false)).GenerateAsync(HoroscopePeriod.Daily, Day, new(new HashSet<ZodiacSign> { ZodiacSign.Leo }), _ct);
        var generated = await Horoscopes().GetOneAsync(null, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, _ct);

        var saved = await Horoscopes().SaveContentAsync(_adminId, null, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, new SaveHoroscopeContentRequest(generated.ContentEn!, generated.ContentHi!, Publish: false), _ct);

        Assert.Equal(HoroscopeStatus.Draft, saved.Status);
        Assert.Single(_db.AuditLogs, a => a.Action == "horoscope.content_save");
    }

    [Fact]
    public async Task Regenerate_is_audited()
    {
        await Horoscopes().AuditRegenerateAsync(_adminId, null, HoroscopePeriod.Monthly, new DateOnly(2027, 1, 15), ZodiacSign.Leo, _ct);

        var log = Assert.Single(_db.AuditLogs, a => a.Action == "horoscope.regenerate");
        Assert.Equal("Monthly:2027-01-01:Leo", log.EntityId);
    }

    // ---------- Reliability ----------

    [Fact]
    public async Task Generator_outage_saves_nothing_and_the_next_run_fills_the_day()
    {
        var report = await Service(new DownGenerator()).GenerateAsync(HoroscopePeriod.Daily, Day, new(), _ct);

        Assert.Equal(12, report.Count(GenerationOutcome.Failed));
        Assert.Empty(await _db.Horoscopes.ToListAsync(_ct));
        Assert.Empty(await _db.HoroscopeVersions.ToListAsync(_ct));

        var retry = await Service(new TemplateGenerator(live: true)).GenerateAsync(HoroscopePeriod.Daily, Day, new(), _ct);

        Assert.Equal(12, retry.Count(GenerationOutcome.NeedsReview));
    }

    [Fact]
    public async Task Regenerate_refuses_a_published_entry()
    {
        await Service(new TemplateGenerator(live: true)).GenerateAsync(HoroscopePeriod.Daily, Day, new(), _ct);
        await Horoscopes().PublishDayAsync(_adminId, null, HoroscopePeriod.Daily, Day, new(null), _ct);

        var ex = await Assert.ThrowsAsync<ConflictException>(() =>
            Service(new TemplateGenerator(live: true)).RegenerateAsync(_astrologerId, _adminId, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, _ct));

        Assert.Equal("horoscope.published", ex.Code);
        Assert.Equal(HoroscopeStatus.Published, (await _db.Horoscopes.SingleAsync(h => h.Sign == ZodiacSign.Leo, _ct)).Status);
    }

    [Fact]
    public async Task Force_never_rewrites_a_published_entry()
    {
        await Service(new TemplateGenerator(live: true)).GenerateAsync(HoroscopePeriod.Daily, Day, new(), _ct);
        await Horoscopes().PublishDayAsync(_adminId, null, HoroscopePeriod.Daily, Day, new(null), _ct);
        var generator = new TemplateGenerator(live: true);

        var report = await Service(generator).GenerateAsync(HoroscopePeriod.Daily, Day, new(Force: true), _ct);

        Assert.Equal(12, report.Count(GenerationOutcome.Skipped));
        Assert.Equal(0, generator.Calls);
    }

    [Fact]
    public async Task Regenerate_during_an_outage_keeps_the_entry()
    {
        await Horoscopes().SaveAsync(_adminId, null, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, new SaveHoroscopeRequest("typed en", "typed hi"), _ct);

        await Assert.ThrowsAsync<ContentGenerationUnavailableException>(() =>
            Service(new DownGenerator()).RegenerateAsync(_astrologerId, _adminId, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, _ct));

        var leo = await _db.Horoscopes.SingleAsync(_ct);
        Assert.Equal(("typed en", HoroscopeSource.Manual), (leo.TextEn, leo.Source));
    }

    [Fact]
    public async Task Usage_is_kept_in_the_generation_record()
    {
        await Service(new TemplateGenerator(live: true, usage: new TokenUsage(900, 400))).GenerateAsync(HoroscopePeriod.Daily, Day, new(), _ct);

        var leo = await _db.Horoscopes.SingleAsync(h => h.Sign == ZodiacSign.Leo, _ct);
        var record = AstroJson.Deserialize<GenerationRecord>(leo.GenerationJson!);
        Assert.Equal((1, 900L, 400L), (record.UsageEn!.Calls, record.UsageEn.InputTokens, record.UsageEn.OutputTokens));
        Assert.Equal(900L, record.UsageHi!.InputTokens);
    }

    [Fact]
    public async Task Every_rashi_gets_a_different_remedy_in_each_language()
    {
        await Service(new TemplateGenerator(live: true)).GenerateAsync(HoroscopePeriod.Daily, Day, new(), _ct);

        var day = await Horoscopes().GetDayAsync(null, HoroscopePeriod.Daily, Day, _ct);

        Assert.Equal(12, day.Signs.Select(s => s.ContentEn!.Remedy).Distinct().Count());
        Assert.Equal(12, day.Signs.Select(s => s.ContentHi!.Remedy).Distinct().Count());
    }

    [Fact]
    public async Task Regenerate_avoids_the_remedies_of_the_other_rashis()
    {
        var generator = new TemplateGenerator(live: true);
        await Service(generator).GenerateAsync(HoroscopePeriod.Daily, Day, new(), _ct);
        var others = (await Horoscopes().GetDayAsync(null, HoroscopePeriod.Daily, Day, _ct)).Signs
            .Where(s => s.Sign != ZodiacSign.Leo).Select(s => s.ContentEn!.Remedy).ToList();

        await Service(generator).RegenerateAsync(_astrologerId, _adminId, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, _ct);

        Assert.Contains(generator.Requests, r => r.Input.Contains("remediesOfOtherSigns", StringComparison.Ordinal));
        var leo = await Horoscopes().GetOneAsync(null, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, _ct);
        Assert.Null(QualityChecker.RemedyClash(leo.ContentEn!.Remedy, others));
    }

    // ---------- Template (offline) text ----------

    [Fact]
    public async Task Template_text_is_labelled_and_cannot_be_published_until_edited()
    {
        await Service(new TemplateGenerator(live: false)).GenerateAsync(HoroscopePeriod.Daily, Day, new(), _ct);

        var day = await Horoscopes().GetDayAsync(null, HoroscopePeriod.Daily, Day, _ct);
        Assert.All(day.Signs, s => Assert.Equal((OfflineTextGenerator.ProviderName, true), (s.Generator, s.IsTemplate)));
        var ex = await Assert.ThrowsAsync<ConflictException>(() => Horoscopes().PublishDayAsync(_adminId, null, HoroscopePeriod.Daily, Day, new(null), _ct));
        Assert.Equal("horoscope.template_text", ex.Code);

        foreach (var sign in day.Signs)
        {
            await Horoscopes().SaveContentAsync(_adminId, null, HoroscopePeriod.Daily, Day, sign.Sign, new SaveHoroscopeContentRequest(sign.ContentEn!, sign.ContentHi!, false), _ct);
        }

        var published = await Horoscopes().PublishDayAsync(_adminId, null, HoroscopePeriod.Daily, Day, new(null), _ct);
        Assert.All(published.Signs, s => Assert.False(s.IsTemplate));
    }

    [Fact]
    public async Task Live_generator_text_is_not_template_text()
    {
        await Service(new TemplateGenerator(live: true)).GenerateAsync(HoroscopePeriod.Daily, Day, new(), _ct);

        var leo = await Horoscopes().GetOneAsync(null, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, _ct);

        Assert.Equal(("test-live", false), (leo.Generator, leo.IsTemplate));
    }

    // ---------- Version history ----------

    [Fact]
    public async Task Versions_keep_the_generated_text_the_edit_the_publish_and_the_regeneration()
    {
        await Service(new TemplateGenerator(live: true)).GenerateAsync(HoroscopePeriod.Daily, Day, new(), _ct);
        var generated = await Horoscopes().GetOneAsync(null, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, _ct);
        var edited = generated.ContentEn! with { Overview = "Edited by the astrologer." };
        await Horoscopes().SaveContentAsync(_adminId, null, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, new SaveHoroscopeContentRequest(edited, generated.ContentHi!, false), _ct);
        await Horoscopes().PublishDayAsync(_adminId, null, HoroscopePeriod.Daily, Day, new(null), _ct);
        await Horoscopes().UnpublishDayAsync(_adminId, null, HoroscopePeriod.Daily, Day, _ct);
        await Service(new TemplateGenerator(live: true)).RegenerateAsync(_astrologerId, _adminId, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, _ct);

        var versions = await Horoscopes().GetVersionsAsync(null, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, _ct);

        Assert.Equal(
            [HoroscopeVersionAction.Regenerated, HoroscopeVersionAction.Unpublished, HoroscopeVersionAction.Published, HoroscopeVersionAction.Edited, HoroscopeVersionAction.Generated],
            versions.Select(v => v.Action));
        Assert.Equal([5, 4, 3, 2, 1], versions.Select(v => v.Number));
        Assert.Equal(generated.TextEn, versions[^1].TextEn);
        Assert.Equal(("test-live", (Guid?)null), (versions[^1].Generator, versions[^1].ActorId));
        Assert.Equal("Edited by the astrologer.", versions[3].ContentEn!.Overview);
        Assert.Equal((HoroscopeSource.Manual, (Guid?)_adminId, (string?)null), (versions[3].Source, versions[3].ActorId, versions[3].Generator));
        Assert.Contains("Edited by the astrologer.", versions[2].TextEn, StringComparison.Ordinal);
        Assert.Equal(HoroscopeStatus.Published, versions[2].Status);
        Assert.Equal(_adminId, versions[0].ActorId);
    }

    [Fact]
    public async Task Versions_of_a_missing_entry_are_empty() =>
        Assert.Empty(await Horoscopes().GetVersionsAsync(null, HoroscopePeriod.Daily, Day, ZodiacSign.Leo, _ct));

    /// <summary>A live generator that is down.</summary>
    private sealed class DownGenerator : ITextGenerator
    {
        public string Name => "down";

        public bool IsLive => true;

        public Task<TextGenerationResult> GenerateAsync(TextGenerationRequest request, CancellationToken cancellationToken) =>
            throw new TextGenerationException("Text generator returned HTTP 503.");
    }

    [Fact]
    public async Task Unknown_astrologer_is_not_found() =>
        await Assert.ThrowsAsync<NotFoundException>(() => Horoscopes().GetOneAsync(Guid.NewGuid(), HoroscopePeriod.Daily, Day, ZodiacSign.Leo, _ct));
}
