using System.Text.Json;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Horoscopes;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Infrastructure.ContentGeneration;

namespace JyotishKalash.UnitTests.Horoscopes;

public sealed class ContentBenchmarkTests : IDisposable
{
    private static readonly DateOnly Day = new(2026, 12, 10);

    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;
    private readonly string _folder = Path.Combine(Path.GetTempPath(), "jk-benchmark-" + Guid.NewGuid().ToString("N"));

    private static List<HoroscopeFactSheet> Sheets() =>
        GocharaEngine.Rashis.Take(3)
            .Select(r => GocharaEngine.Daily(r, SkyBuilder.Snapshot(Day), [], new DayPanchang(DayOfWeek.Thursday, 6, Paksha.Krishna, Yoga.Shubha, Karana.Bava, true), Nakshatra.Pushya, GocharaRules.Default, "ref"))
            .ToList();

    public void Dispose()
    {
        if (Directory.Exists(_folder))
        {
            Directory.Delete(_folder, recursive: true);
        }
    }

    [Fact]
    public async Task Every_profile_writes_every_sheet_in_every_language_and_cost_comes_from_reported_tokens()
    {
        var profiles = new List<BenchmarkProfile>
        {
            new("offline", new OfflineTextGenerator()),
            new("metered", new MeteredGenerator(new TokenUsage(1000, 500)), InputPricePerMillion: 0.30, OutputPricePerMillion: 2.50),
        };

        var entries = await ContentBenchmark.RunAsync(Sheets(), profiles, [ContentLanguage.En, ContentLanguage.Hi], new HoroscopeOptions(), null, _ct);
        var summaries = ContentBenchmark.Summarise(entries, profiles);

        Assert.Equal(2 * 3 * 2, entries.Count);
        Assert.Equal(["offline", "offline", "metered", "metered"], summaries.Select(s => s.Profile));
        var offline = summaries[0];
        Assert.Equal((3, 3, 0, false, 0.0), (offline.Entries, offline.Passed, offline.NoText, offline.TokensReported, offline.CostUsd));
        var metered = summaries.First(s => s.Profile == "metered" && s.Language == ContentLanguage.En);
        Assert.True(metered.TokensReported);
        Assert.Equal((3000L, 1500L), (metered.InputTokens, metered.OutputTokens));
        Assert.Equal((3000 * 0.30 + 1500 * 2.50) / 1_000_000, metered.CostUsd, 9);
        Assert.InRange(metered.MaxCrossSignOverlap, 0, 1);
    }

    [Fact]
    public async Task A_failing_service_is_counted_as_no_text_with_its_issue()
    {
        var profiles = new List<BenchmarkProfile> { new("down", new DownGenerator()) };

        var entries = await ContentBenchmark.RunAsync(Sheets(), profiles, [ContentLanguage.En], new HoroscopeOptions { MaxRewrites = 1 }, null, _ct);
        var summary = Assert.Single(ContentBenchmark.Summarise(entries, profiles));

        Assert.Equal((3, 0, 3, 2.0), (summary.NoText, summary.Passed, summary.Entries - summary.Passed, summary.AverageAttempts));
        Assert.Equal(3, summary.IssuesByCode["generator"]);
    }

    [Fact]
    public async Task Reports_include_the_input_the_results_and_blind_review_sheets()
    {
        var sheets = Sheets();
        var profiles = new List<BenchmarkProfile> { new("offline", new OfflineTextGenerator()), new("svc-zeta", new OfflineTextGenerator()) };
        var entries = await ContentBenchmark.RunAsync(sheets, profiles, [ContentLanguage.En, ContentLanguage.Hi], new HoroscopeOptions(), null, _ct);

        await ContentBenchmark.WriteReportsAsync(_folder, sheets, entries, ContentBenchmark.Summarise(entries, profiles), ["svc-zeta", "offline"], _ct);

        var facts = JsonSerializer.Deserialize<List<HoroscopeFactSheet>>(await File.ReadAllTextAsync(Path.Combine(_folder, "facts.json"), _ct), AstroJson.Options);
        Assert.Equal(sheets.Select(s => (s.Rashi, s.Start, s.MoonHouse, s.Transits.Count)), facts!.Select(s => (s.Rashi, s.Start, s.MoonHouse, s.Transits.Count)));
        Assert.True(File.Exists(Path.Combine(_folder, "offline", "aries.hi.json")));
        Assert.Equal(1 + (2 * 2), File.ReadAllLines(Path.Combine(_folder, "summary.csv")).Length);
        var key = await File.ReadAllTextAsync(Path.Combine(_folder, "review", "key.md"), _ct);
        Assert.Contains("| A | svc-zeta |", key, StringComparison.Ordinal);
        var a = await File.ReadAllTextAsync(Path.Combine(_folder, "review", "A.md"), _ct);
        Assert.DoesNotContain("svc-zeta", a, StringComparison.Ordinal);
        Assert.Contains("## Aries", a, StringComparison.Ordinal);
        Assert.Contains("| Jyotish (1–5) | English (1–5) | Hindi (1–5) | Comments |", a, StringComparison.Ordinal);
    }

    [Fact]
    public void A_configured_profile_needs_url_model_and_key()
    {
        Assert.Throws<InvalidOperationException>(() => BenchmarkGenerators.Create("gemini", new BenchmarkProfileOptions { BaseUrl = "https://x.test/v1/", Model = "m" }, TimeProvider.System));
        Assert.Throws<InvalidOperationException>(() => BenchmarkGenerators.Create("groq", null, TimeProvider.System));

        var profile = BenchmarkGenerators.Create("gemini", new BenchmarkProfileOptions
        {
            BaseUrl = "https://x.test/v1beta/openai/", Model = "gemini-3.5-flash-lite", ApiKey = "k", InputPricePerMillion = 0.3, DelayBetweenCallsMs = 10,
        }, TimeProvider.System);

        Assert.Equal(("chat-completions:gemini-3.5-flash-lite", 0.3), (profile.Generator.Name, profile.InputPricePerMillion));
        Assert.IsType<PacedTextGenerator>(profile.Generator);
        Assert.IsType<OfflineTextGenerator>(BenchmarkGenerators.Create("offline", null, TimeProvider.System).Generator);
    }

    [Fact]
    public void Cross_sign_overlap_compares_every_pair()
    {
        var overlaps = BenchmarkMetrics.CrossSignOverlaps(["one two three four", "one two three four", "five six seven eight"]);

        Assert.Equal([1.0, 0.0, 0.0], overlaps);
        Assert.Equal(4, BenchmarkMetrics.WordCount(" one  two\nthree four "));
    }

    /// <summary>The template writer, reporting fixed token usage like a paid service.</summary>
    private sealed class MeteredGenerator(TokenUsage usage) : ITextGenerator
    {
        private readonly OfflineTextGenerator _inner = new();

        public string Name => "metered";

        public bool IsLive => true;

        public async Task<TextGenerationResult> GenerateAsync(TextGenerationRequest request, CancellationToken cancellationToken) =>
            (await _inner.GenerateAsync(request, cancellationToken)) with { Usage = usage };
    }

    private sealed class DownGenerator : ITextGenerator
    {
        public string Name => "down";

        public bool IsLive => true;

        public Task<TextGenerationResult> GenerateAsync(TextGenerationRequest request, CancellationToken cancellationToken) =>
            throw new TextGenerationException("Text generator returned HTTP 429.");
    }
}
