using System.Diagnostics;
using System.Globalization;
using System.Text;
using System.Text.Json;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Horoscopes;
using JyotishKalash.Domain.Astrology;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Infrastructure.ContentGeneration;

/// <summary>
/// One text service to compare (<c>ContentGeneration:Benchmark:Profiles:&lt;name&gt;</c>): the usual generator settings plus
/// prices for the cost estimate and a pause between calls for services with tight rate limits. Keys come from
/// user-secrets only.
/// </summary>
public sealed class BenchmarkProfileOptions : ContentGenerationOptions
{
    public new const string SectionName = "ContentGeneration:Benchmark:Profiles";

    /// <summary>USD per million prompt tokens (for the cost estimate only).</summary>
    public double InputPricePerMillion { get; set; }

    /// <summary>USD per million completion tokens, reasoning tokens included.</summary>
    public double OutputPricePerMillion { get; set; }

    /// <summary>Pause before each call, to stay under a service's requests- or tokens-per-minute limit.</summary>
    public int DelayBetweenCallsMs { get; set; }
}

/// <summary>A text service under test: its generator and prices.</summary>
public sealed record BenchmarkProfile(string Name, ITextGenerator Generator, double InputPricePerMillion = 0, double OutputPricePerMillion = 0);

/// <summary>One Rashi in one language, written by one profile.</summary>
public sealed record BenchmarkEntry(string Profile, ZodiacSign Rashi, ContentLanguage Language, WriteResult Result)
{
    public bool PassedFirstTime => Result.Passed && Result.Attempts == 1;

    public int Words => Result.Content is null ? 0 : BenchmarkMetrics.WordCount(Result.Content.ToPlainText());
}

/// <summary>Totals for one profile and language.</summary>
public sealed record BenchmarkSummary(
    string Profile,
    ContentLanguage Language,
    int Entries,
    int PassedFirstTime,
    int Passed,
    int NoText,
    double AverageAttempts,
    IReadOnlyDictionary<string, int> IssuesByCode,
    double AverageWords,
    double MaxCrossSignOverlap,
    double MeanCrossSignOverlap,
    long InputTokens,
    long OutputTokens,
    long ReasoningTokens,
    bool TokensReported,
    double CostUsd,
    double AverageSecondsPerEntry,
    double TotalSeconds,
    int DistinctRemedies);

/// <summary>
/// Compares text services on the same fact sheets: each profile writes every sheet in every language through the real
/// <see cref="HoroscopeWriter"/> (same brief, same quality checks, same rewrites), with no recent entries so every profile
/// starts equal. Nothing is saved to the database; the caller writes the reports.
/// </summary>
public static class ContentBenchmark
{
    public static async Task<IReadOnlyList<BenchmarkEntry>> RunAsync(
        IReadOnlyList<HoroscopeFactSheet> sheets,
        IReadOnlyList<BenchmarkProfile> profiles,
        IReadOnlyList<ContentLanguage> languages,
        HoroscopeOptions options,
        Func<string, Task>? progress,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(sheets);
        ArgumentNullException.ThrowIfNull(profiles);
        ArgumentNullException.ThrowIfNull(languages);
        var entries = new List<BenchmarkEntry>();
        foreach (var profile in profiles)
        {
            var writer = new HoroscopeWriter(profile.Generator, Options.Create(options), NullLogger<HoroscopeWriter>.Instance);
            // As in production: each Rashi's remedy must differ from those already given for the same period.
            var remedies = languages.ToDictionary(l => l, _ => new List<string>());
            foreach (var sheet in sheets)
            {
                foreach (var language in languages)
                {
                    var result = await writer.WriteAsync(sheet, language, [], cancellationToken, remedies[language]);
                    if (!string.IsNullOrWhiteSpace(result.Content?.Remedy))
                    {
                        remedies[language].Add(result.Content.Remedy);
                    }

                    entries.Add(new BenchmarkEntry(profile.Name, sheet.Rashi, language, result));
                    if (progress is not null)
                    {
                        await progress(string.Create(CultureInfo.InvariantCulture,
                            $"{profile.Name} {sheet.Rashi} {language}: {(result.Passed ? "passed" : "needs review")} after {result.Attempts} attempt(s)"));
                    }
                }
            }
        }

        return entries;
    }

    public static IReadOnlyList<BenchmarkSummary> Summarise(IReadOnlyList<BenchmarkEntry> entries, IReadOnlyList<BenchmarkProfile> profiles)
    {
        ArgumentNullException.ThrowIfNull(entries);
        ArgumentNullException.ThrowIfNull(profiles);
        return entries
            .GroupBy(e => (e.Profile, e.Language))
            .Select(g =>
            {
                var profile = profiles.First(p => p.Name == g.Key.Profile);
                var list = g.ToList();
                var usage = list.Select(e => e.Result.Usage ?? GenerationUsage.None).ToList();
                var (input, output) = (usage.Sum(u => u.InputTokens), usage.Sum(u => u.OutputTokens));
                var overlaps = BenchmarkMetrics.CrossSignOverlaps(list.Where(e => e.Result.Content is not null).Select(e => e.Result.Content!.Overview).ToList());
                var seconds = usage.Sum(u => u.DurationMs) / 1000.0;
                return new BenchmarkSummary(
                    g.Key.Profile,
                    g.Key.Language,
                    list.Count,
                    list.Count(e => e.PassedFirstTime),
                    list.Count(e => e.Result.Passed),
                    list.Count(e => e.Result.Content is null),
                    list.Average(e => e.Result.Attempts),
                    list.SelectMany(e => e.Result.Issues).GroupBy(i => i.Code).OrderBy(c => c.Key, StringComparer.Ordinal).ToDictionary(c => c.Key, c => c.Count()),
                    list.Where(e => e.Words > 0).Select(e => (double)e.Words).DefaultIfEmpty(0).Average(),
                    overlaps.DefaultIfEmpty(0).Max(),
                    overlaps.DefaultIfEmpty(0).Average(),
                    input,
                    output,
                    usage.Sum(u => u.ReasoningTokens),
                    usage.Any(u => u.Reported),
                    ((input * profile.InputPricePerMillion) + (output * profile.OutputPricePerMillion)) / 1_000_000,
                    list.Count == 0 ? 0 : seconds / list.Count,
                    seconds,
                    list.Select(e => e.Result.Content?.Remedy).Where(r => !string.IsNullOrWhiteSpace(r)).Distinct(StringComparer.OrdinalIgnoreCase).Count());
            })
            .OrderBy(s => profiles.ToList().FindIndex(p => p.Name == s.Profile))
            .ThenBy(s => s.Language)
            .ToList();
    }

    /// <summary>
    /// Writes the reports to <paramref name="folder"/>: <c>facts.json</c> (the input), <c>summary.md</c> and
    /// <c>summary.csv</c> (metrics), <c>&lt;profile&gt;/*.json</c> (every result), and <c>review/</c>: one file per profile
    /// under a neutral letter for the astrologer, with <c>review/key.md</c> saying which letter is which.
    /// </summary>
    public static async Task WriteReportsAsync(
        string folder,
        IReadOnlyList<HoroscopeFactSheet> sheets,
        IReadOnlyList<BenchmarkEntry> entries,
        IReadOnlyList<BenchmarkSummary> summaries,
        IReadOnlyList<string> blindOrder,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(sheets);
        ArgumentNullException.ThrowIfNull(entries);
        ArgumentNullException.ThrowIfNull(summaries);
        ArgumentNullException.ThrowIfNull(blindOrder);
        Directory.CreateDirectory(folder);
        var json = new JsonSerializerOptions(AstroJson.Options)
        {
            WriteIndented = true,
            Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        };
        await File.WriteAllTextAsync(Path.Combine(folder, "facts.json"), JsonSerializer.Serialize(sheets, json), cancellationToken);

        foreach (var entry in entries)
        {
            var dir = Directory.CreateDirectory(Path.Combine(folder, Safe(entry.Profile))).FullName;
            var file = Path.Combine(dir, $"{entry.Rashi.ToString().ToLowerInvariant()}.{entry.Language.ToString().ToLowerInvariant()}.json");
            await File.WriteAllTextAsync(file, JsonSerializer.Serialize(entry.Result, json), cancellationToken);
        }

        await File.WriteAllTextAsync(Path.Combine(folder, "summary.md"), SummaryMarkdown(sheets, summaries), cancellationToken);
        await File.WriteAllTextAsync(Path.Combine(folder, "summary.csv"), SummaryCsv(summaries), cancellationToken);

        var review = Directory.CreateDirectory(Path.Combine(folder, "review")).FullName;
        var key = new StringBuilder("# Which letter is which\n\nKeep this file from the reviewer until the scores are in.\n\n| Letter | Profile |\n|---|---|\n");
        for (var i = 0; i < blindOrder.Count; i++)
        {
            var letter = ((char)('A' + i)).ToString();
            key.Append(CultureInfo.InvariantCulture, $"| {letter} | {blindOrder[i]} |\n");
            await File.WriteAllTextAsync(
                Path.Combine(review, $"{letter}.md"),
                ReviewMarkdown(letter, sheets, entries.Where(e => e.Profile == blindOrder[i]).ToList()),
                cancellationToken);
        }

        await File.WriteAllTextAsync(Path.Combine(review, "key.md"), key.ToString(), cancellationToken);
    }

    private static string SummaryMarkdown(IReadOnlyList<HoroscopeFactSheet> sheets, IReadOnlyList<BenchmarkSummary> summaries)
    {
        var first = sheets.Count > 0 ? sheets[0] : null;
        var sb = new StringBuilder();
        sb.Append("# Rashiphal text service benchmark\n\n");
        if (first is not null)
        {
            sb.Append(CultureInfo.InvariantCulture, $"{first.Period} horoscopes for {first.Start:yyyy-MM-dd}, {sheets.Count} Rashi(s), rules {first.RulesVersion}. ");
        }

        sb.Append("Every service wrote the same fact sheets (`facts.json`) through the production writer and quality checks, with no recent entries.\n\n");
        sb.Append("| Profile | Lang | Passed first time | Passed after rewrites | No text | Avg attempts | Issues left (by code) | Avg words | Distinct remedies | Cross-sign overlap max / mean | Tokens in / out (reasoning) | Est. cost USD | Avg s / entry | Total s |\n");
        sb.Append("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n");
        foreach (var s in summaries)
        {
            var issues = s.IssuesByCode.Count == 0 ? "none" : string.Join(", ", s.IssuesByCode.Select(i => $"{i.Key} {i.Value}"));
            var tokens = s.TokensReported ? string.Create(CultureInfo.InvariantCulture, $"{s.InputTokens:N0} / {s.OutputTokens:N0} ({s.ReasoningTokens:N0})") : "not reported";
            sb.Append(CultureInfo.InvariantCulture,
                $"| {s.Profile} | {s.Language} | {s.PassedFirstTime}/{s.Entries} | {s.Passed}/{s.Entries} | {s.NoText} | {s.AverageAttempts:0.00} | {issues} | {s.AverageWords:0} | {s.DistinctRemedies}/{s.Entries - s.NoText} | {s.MaxCrossSignOverlap:0.00} / {s.MeanCrossSignOverlap:0.00} | {tokens} | {s.CostUsd:0.0000} | {s.AverageSecondsPerEntry:0.0} | {s.TotalSeconds:0} |\n");
        }

        sb.Append("""

            **Reading the table**

            - *Passed*: every automatic check passed (sections and word limits, lucky hints, rating, dates, banned and unsafe phrases, Devanagari for Hindi, and every graha, sign, house and event mentioned matches the facts).
            - *Issues left*: checks still failing after the last rewrite. `fact` = astrological statement not in the facts, `length` = word limits, `repetition` = too close to recent text, `script` = Hindi not in Devanagari, `schema` = not the JSON asked for, `generator` = the service failed.
            - *Cross-sign overlap*: share of three-word phrases two Rashis' overviews have in common (0 = none, 1 = identical). High values mean the 12 signs read alike.
            - *Distinct remedies*: different remedies among the texts written; each Rashi's remedy must differ from those other Rashis already have that day.
            - *Est. cost*: from the tokens the service reported and the prices in the profile; reasoning tokens are billed as output.
            - Naturalness of English and Hindi and astrological soundness are for the astrologer: see `review/`.

            """);
        return sb.ToString();
    }

    private static string SummaryCsv(IReadOnlyList<BenchmarkSummary> summaries)
    {
        var sb = new StringBuilder("profile,language,entries,passed_first_time,passed,no_text,avg_attempts,issues,avg_words,distinct_remedies,max_cross_sign_overlap,mean_cross_sign_overlap,input_tokens,output_tokens,reasoning_tokens,tokens_reported,cost_usd,avg_seconds_per_entry,total_seconds\n");
        foreach (var s in summaries)
        {
            var issues = string.Join(' ', s.IssuesByCode.Select(i => $"{i.Key}:{i.Value}"));
            sb.Append(CultureInfo.InvariantCulture,
                $"{Csv(s.Profile)},{s.Language},{s.Entries},{s.PassedFirstTime},{s.Passed},{s.NoText},{s.AverageAttempts:0.00},{Csv(issues)},{s.AverageWords:0},{s.DistinctRemedies},{s.MaxCrossSignOverlap:0.000},{s.MeanCrossSignOverlap:0.000},{s.InputTokens},{s.OutputTokens},{s.ReasoningTokens},{s.TokensReported},{s.CostUsd:0.000000},{s.AverageSecondsPerEntry:0.00},{s.TotalSeconds:0.0}\n");
        }

        return sb.ToString();
    }

    private static string ReviewMarkdown(string letter, IReadOnlyList<HoroscopeFactSheet> sheets, IReadOnlyList<BenchmarkEntry> entries)
    {
        var sb = new StringBuilder();
        sb.Append(CultureInfo.InvariantCulture, $"# Writer {letter}\n\n");
        sb.Append("For each Rashi, read the facts, then the English and Hindi text, and score 1 (poor) to 5 (excellent):\n");
        sb.Append("**Jyotish** (consistent with the facts and sound), **English** (natural, warm, not repetitive), **Hindi** (natural, as people speak and read it).\n\n");
        foreach (var sheet in sheets)
        {
            sb.Append(CultureInfo.InvariantCulture, $"## {sheet.Rashi}\n\n**Facts:** {FactsLine(sheet)}\n\n");
            foreach (var entry in entries.Where(e => e.Rashi == sheet.Rashi).OrderBy(e => e.Language))
            {
                sb.Append(CultureInfo.InvariantCulture, $"### {(entry.Language == ContentLanguage.Hi ? "Hindi" : "English")}");
                sb.Append(entry.Result.Passed ? "\n\n" : " (did not pass every automatic check)\n\n");
                sb.Append(entry.Result.Content is null ? "_No text was produced._\n\n" : Sections(entry.Result.Content));
            }

            sb.Append("| Jyotish (1–5) | English (1–5) | Hindi (1–5) | Comments |\n|---|---|---|---|\n|  |  |  |  |\n\n");
        }

        return sb.ToString();
    }

    private static string Sections(HoroscopeContent c)
    {
        var sb = new StringBuilder();
        foreach (var (name, text) in new[] { ("Overview", c.Overview), ("Love", c.Love), ("Career", c.Career), ("Money", c.Money), ("Health", c.Health), ("Remedy", c.Remedy) })
        {
            sb.Append(CultureInfo.InvariantCulture, $"- **{name}:** {text}\n");
        }

        if (c.LuckyNumber is not null || c.LuckyColour is not null || c.Rating is not null)
        {
            sb.Append(CultureInfo.InvariantCulture, $"- **Lucky number / colour / rating:** {c.LuckyNumber} / {c.LuckyColour} / {c.Rating}\n");
        }

        foreach (var d in c.KeyDates ?? [])
        {
            sb.Append(CultureInfo.InvariantCulture, $"- **{d.Date:yyyy-MM-dd}:** {d.Note}\n");
        }

        foreach (var q in c.QuarterHighlights ?? [])
        {
            sb.Append(CultureInfo.InvariantCulture, $"- **Quarter:** {q}\n");
        }

        return sb.Append('\n').ToString();
    }

    private static string FactsLine(HoroscopeFactSheet s)
    {
        var transits = string.Join("; ", s.Transits.Select(t =>
            string.Create(CultureInfo.InvariantCulture, $"{t.Graha} in {t.Sign} (house {t.House}, {t.Nature}{(t.Retrograde ? ", retrograde" : string.Empty)}{(t.Combust ? ", combust" : string.Empty)})")));
        var saturn = s.SaturnStatus is { } st ? $" Saturn status: {st}." : string.Empty;
        var events = s.Events.Count == 0 ? string.Empty
            : " Events: " + string.Join("; ", s.Events.Select(e => string.Create(CultureInfo.InvariantCulture, $"{e.Date:yyyy-MM-dd} {e.Kind} {e.Graha} {e.Sign} (house {e.House})"))) + ".";
        var panchang = s.Panchang is { } p ? string.Create(CultureInfo.InvariantCulture, $" Panchang: {p.Vara}, tithi {p.Tithi} {p.Paksha}.") : string.Empty;
        return transits + "." + saturn + events + panchang;
    }

    private static string Safe(string name) => string.Concat(name.Select(c => char.IsLetterOrDigit(c) || c is '-' or '_' or '.' ? c : '_'));

    private static string Csv(string value) => value.Contains(',', StringComparison.Ordinal) || value.Contains('"', StringComparison.Ordinal)
        ? "\"" + value.Replace("\"", "\"\"", StringComparison.Ordinal) + "\""
        : value;
}

/// <summary>Small measures used by the benchmark.</summary>
public static class BenchmarkMetrics
{
    public static int WordCount(string text) =>
        string.IsNullOrWhiteSpace(text) ? 0 : text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries).Length;

    /// <summary>Phrase overlap of every pair of texts (how alike the Rashis read on the same day).</summary>
    public static IReadOnlyList<double> CrossSignOverlaps(IReadOnlyList<string> texts)
    {
        ArgumentNullException.ThrowIfNull(texts);
        var result = new List<double>();
        for (var i = 0; i < texts.Count; i++)
        {
            for (var j = i + 1; j < texts.Count; j++)
            {
                result.Add(Math.Max(QualityChecker.Overlap(texts[i], texts[j]), QualityChecker.Overlap(texts[j], texts[i])));
            }
        }

        return result;
    }
}

/// <summary>Waits before every call (rate-limited services), then calls the inner generator.</summary>
public sealed class PacedTextGenerator(ITextGenerator inner, TimeSpan delay, TimeProvider timeProvider) : ITextGenerator
{
    public string Name => inner.Name;

    public bool IsLive => inner.IsLive;

    public async Task<TextGenerationResult> GenerateAsync(TextGenerationRequest request, CancellationToken cancellationToken)
    {
        if (delay > TimeSpan.Zero)
        {
            await Task.Delay(delay, timeProvider, cancellationToken);
        }

        return await inner.GenerateAsync(request, cancellationToken);
    }
}

/// <summary>Builds a benchmark profile's generator outside the DI container (each profile has its own service and key).</summary>
public static class BenchmarkGenerators
{
    /// <summary>The built-in <c>offline</c> profile (template text) is the baseline; any other name is a configured service.</summary>
    public static BenchmarkProfile Create(string name, BenchmarkProfileOptions? options, TimeProvider timeProvider)
    {
        if (name == OfflineTextGenerator.ProviderName)
        {
            return new BenchmarkProfile(name, new OfflineTextGenerator());
        }

        if (options is null || !Uri.TryCreate(options.BaseUrl.EndsWith('/') ? options.BaseUrl : options.BaseUrl + "/", UriKind.Absolute, out var baseUri)
            || options.Model.Length == 0 || options.ApiKey.Length == 0)
        {
            throw new InvalidOperationException(
                $"Benchmark profile '{name}' needs BaseUrl, Model and ApiKey under {BenchmarkProfileOptions.SectionName}:{name} (key in user-secrets).");
        }

        var http = new HttpClient { BaseAddress = baseUri, Timeout = TimeSpan.FromSeconds(options.TimeoutSeconds) };
        var value = string.IsNullOrEmpty(options.AuthScheme) ? options.ApiKey : $"{options.AuthScheme} {options.ApiKey}";
        http.DefaultRequestHeaders.TryAddWithoutValidation(options.AuthHeader, value);
        ITextGenerator generator = new ChatCompletionsTextGenerator(http, Options.Create<ContentGenerationOptions>(options));
        if (options.DelayBetweenCallsMs > 0)
        {
            generator = new PacedTextGenerator(generator, TimeSpan.FromMilliseconds(options.DelayBetweenCallsMs), timeProvider);
        }

        return new BenchmarkProfile(name, generator, options.InputPricePerMillion, options.OutputPricePerMillion);
    }

    /// <summary>Profiles in a random order with letters A, B, … so the reviewer cannot tell which service wrote what.</summary>
    public static IReadOnlyList<string> BlindOrder(IEnumerable<string> profiles)
    {
        var order = profiles.ToArray();
        Random.Shared.Shuffle(order);
        return order;
    }
}
