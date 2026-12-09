using System.Diagnostics;
using JyotishKalash.Domain.Astrology;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Application.Horoscopes;

/// <summary>Result of writing one horoscope in one language.</summary>
/// <param name="Content">The last draft (null if none could be parsed).</param>
/// <param name="Passed">Every quality check passed; publishable.</param>
/// <param name="Attempts">Drafts requested (1 + rewrites).</param>
/// <param name="Issues">Issues of the last draft (empty when passed).</param>
/// <param name="Usage">Tokens and time of all attempts; null for a language that was kept, not written.</param>
public sealed record WriteResult(HoroscopeContent? Content, bool Passed, int Attempts, IReadOnlyList<QualityIssue> Issues, GenerationUsage? Usage = null);

/// <summary>Cost of writing one language: calls made, tokens the service reported and time spent waiting for it.</summary>
/// <param name="Calls">Generator calls, failed ones included.</param>
/// <param name="InputTokens">Prompt tokens of all calls that reported usage.</param>
/// <param name="OutputTokens">Completion tokens of all calls that reported usage.</param>
/// <param name="ReasoningTokens">Reasoning tokens, where reported separately (already part of <paramref name="OutputTokens"/>).</param>
/// <param name="DurationMs">Time spent in the generator.</param>
/// <param name="Reported">True when at least one call reported its tokens.</param>
public sealed record GenerationUsage(int Calls, long InputTokens, long OutputTokens, long ReasoningTokens, long DurationMs, bool Reported)
{
    public static readonly GenerationUsage None = new(0, 0, 0, 0, 0, false);

    public GenerationUsage Add(TokenUsage? usage, TimeSpan duration) => new(
        Calls + 1,
        InputTokens + (usage?.InputTokens ?? 0),
        OutputTokens + (usage?.OutputTokens ?? 0),
        ReasoningTokens + (usage?.ReasoningTokens ?? 0),
        DurationMs + (long)duration.TotalMilliseconds,
        Reported || usage is not null);
}

/// <summary>
/// Writes one horoscope from a fact sheet: asks the text generator, parses and checks the draft, and asks again with the
/// problems listed (up to <c>Horoscopes:MaxRewrites</c> times). A draft that still fails is returned for review.
/// </summary>
public sealed partial class HoroscopeWriter(ITextGenerator generator, IOptions<HoroscopeOptions> options, ILogger<HoroscopeWriter> logger)
{
    public StyleGuide Style { get; init; } = StyleGuide.Default;

    public string GeneratorName => generator.Name;

    public bool IsLive => generator.IsLive;

    public async Task<WriteResult> WriteAsync(
        HoroscopeFactSheet facts,
        ContentLanguage language,
        IReadOnlyList<HoroscopeContent> recent,
        CancellationToken cancellationToken,
        IReadOnlyList<string>? remediesTaken = null)
    {
        var brief = WritingBrief.For(facts, language, recent, remediesTaken);
        var maxAttempts = 1 + options.Value.MaxRewrites;
        IReadOnlyList<QualityIssue> issues = [];
        HoroscopeContent? last = null;
        var usage = GenerationUsage.None;
        for (var attempt = 1; attempt <= maxAttempts; attempt++)
        {
            string answer;
            var started = Stopwatch.GetTimestamp();
            try
            {
                var result = await generator.GenerateAsync(brief.ToRequest(Style, issues), cancellationToken);
                usage = usage.Add(result.Usage, Stopwatch.GetElapsedTime(started));
                answer = result.Text;
            }
            catch (TextGenerationException ex)
            {
                usage = usage.Add(null, Stopwatch.GetElapsedTime(started));
                LogGeneratorFailed(ex, facts.Rashi, facts.Period, facts.Start, language, attempt);
                issues = [new QualityIssue("generator", "content", ex.Message)];
                continue;
            }

            var (content, parseIssue) = QualityChecker.Parse(answer);
            if (content is null)
            {
                issues = [parseIssue!];
            }
            else
            {
                last = content;
                issues = QualityChecker.Check(content, brief, Style, options.Value.RepetitionThreshold);
                if (issues.Count == 0)
                {
                    return new WriteResult(content, true, attempt, [], usage);
                }
            }

            if (logger.IsEnabled(LogLevel.Information))
            {
                var summary = string.Join("; ", issues.Select(i => $"{i.Code}/{i.Section}"));
                LogRejected(facts.Rashi, facts.Period, facts.Start, language, attempt, summary);
            }
        }

        return new WriteResult(last, false, maxAttempts, issues, usage);
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Text generator failed for {Rashi} {Period} {Start} ({Language}), attempt {Attempt}")]
    private partial void LogGeneratorFailed(Exception exception, ZodiacSign rashi, HoroscopePeriod period, DateOnly start, ContentLanguage language, int attempt);

    [LoggerMessage(Level = LogLevel.Information, Message = "Draft for {Rashi} {Period} {Start} ({Language}) attempt {Attempt} rejected: {Issues}")]
    private partial void LogRejected(ZodiacSign rashi, HoroscopePeriod period, DateOnly start, ContentLanguage language, int attempt, string issues);
}
