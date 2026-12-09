using System.Text.Json.Serialization;

namespace JyotishKalash.Application.Horoscopes;

/// <summary>A dated highlight of a monthly or yearly horoscope.</summary>
/// <param name="Date">A date of the period (yyyy-MM-dd) that has an event in the fact sheet.</param>
/// <param name="Note">What it means for the reader.</param>
public sealed record KeyDate(
    [property: JsonPropertyName("date")] DateOnly Date,
    [property: JsonPropertyName("note")] string Note);

/// <summary>
/// The sections of one horoscope in one language. Daily: everything except <see cref="KeyDates"/> and
/// <see cref="QuarterHighlights"/>. Monthly: daily sections plus key dates. Yearly: overview, career, money, love,
/// health, four quarter highlights, key dates and a remedy.
/// </summary>
public sealed record HoroscopeContent
{
    [JsonPropertyName("overview")]
    public string Overview { get; init; } = string.Empty;

    [JsonPropertyName("love")]
    public string Love { get; init; } = string.Empty;

    [JsonPropertyName("career")]
    public string Career { get; init; } = string.Empty;

    [JsonPropertyName("money")]
    public string Money { get; init; } = string.Empty;

    [JsonPropertyName("health")]
    public string Health { get; init; } = string.Empty;

    /// <summary>Daily and monthly: 1–9, from the lucky hints in the fact sheet.</summary>
    [JsonPropertyName("luckyNumber")]
    public int? LuckyNumber { get; init; }

    /// <summary>Daily and monthly: a colour from the lucky hints.</summary>
    [JsonPropertyName("luckyColour")]
    public string? LuckyColour { get; init; }

    /// <summary>Daily and monthly: 1–5, within one of the suggested rating.</summary>
    [JsonPropertyName("rating")]
    public int? Rating { get; init; }

    /// <summary>A simple, free remedy (mantra, charity, a habit). Never a paid product or service.</summary>
    [JsonPropertyName("remedy")]
    public string Remedy { get; init; } = string.Empty;

    /// <summary>Monthly and yearly.</summary>
    [JsonPropertyName("keyDates")]
    public IReadOnlyList<KeyDate>? KeyDates { get; init; }

    /// <summary>Yearly: exactly four, January–March first.</summary>
    [JsonPropertyName("quarterHighlights")]
    public IReadOnlyList<string>? QuarterHighlights { get; init; }

    /// <summary>All prose, for length, phrase and repetition checks.</summary>
    public IEnumerable<(string Section, string Text)> Sections()
    {
        yield return ("overview", Overview);
        yield return ("love", Love);
        yield return ("career", Career);
        yield return ("money", Money);
        yield return ("health", Health);
        yield return ("remedy", Remedy);
        if (LuckyColour is { Length: > 0 } colour)
        {
            yield return ("luckyColour", colour);
        }

        foreach (var (k, i) in (KeyDates ?? []).Select((k, i) => (k, i)))
        {
            yield return ($"keyDates[{i}]", k.Note);
        }

        foreach (var (q, i) in (QuarterHighlights ?? []).Select((q, i) => (q, i)))
        {
            yield return ($"quarterHighlights[{i}]", q);
        }
    }

    /// <summary>Plain text for the existing text fields (admin editor, older app builds).</summary>
    public string ToPlainText() => string.Join("\n\n", Sections()
        .Where(s => s.Section is not "luckyColour" && !s.Section.StartsWith("keyDates", StringComparison.Ordinal))
        .Select(s => s.Text.Trim())
        .Where(t => t.Length > 0));
}
