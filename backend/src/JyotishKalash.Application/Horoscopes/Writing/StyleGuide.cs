using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.Application.Horoscopes;

/// <summary>Traditional number and colour of a graha (for the lucky number and colour).</summary>
public sealed record LuckyHint(int Number, string ColourEn, string ColourHi);

/// <summary>
/// The house style (<c>Horoscopes/Data/horoscope-style.json</c>, embedded): tone, Hindi guidance, word limits, banned
/// clichés, unsafe phrases, remedy examples and lucky hints. Loaded into every brief and used by the quality checks.
/// </summary>
public sealed partial class StyleGuide
{
    private const string ResourceName = "JyotishKalash.Application.Horoscopes.Data.horoscope-style.json";

    private static readonly JsonSerializerOptions FileOptions = new(JsonSerializerDefaults.Web)
    {
        ReadCommentHandling = JsonCommentHandling.Skip,
        AllowTrailingCommas = true,
    };

    private static readonly Lazy<StyleGuide> Embedded = new(() =>
    {
        using var stream = typeof(StyleGuide).Assembly.GetManifestResourceStream(ResourceName)
            ?? throw new InvalidOperationException($"Embedded resource {ResourceName} is missing.");
        using var reader = new StreamReader(stream);
        return Parse(reader.ReadToEnd());
    });

    private readonly StyleFile _file;
    private readonly List<(string Phrase, Regex Pattern)> _banned;
    private readonly List<(string Phrase, Regex Pattern)> _unsafe;

    private StyleGuide(StyleFile file)
    {
        _file = file;
        _banned = (file.BannedPhrases ?? []).Select(p => (p, Matcher(p))).ToList();
        _unsafe = (file.UnsafePhrases ?? []).Select(p => (p, Matcher(p))).ToList();
        Lucky = Enum.GetValues<Planet>().ToDictionary(
            p => p,
            p => file.LuckyHints is not null && file.LuckyHints.TryGetValue(JsonNamingPolicy.CamelCase.ConvertName(p.ToString()), out var h)
                ? new LuckyHint(h.Number, h.Colour.En, h.Colour.Hi)
                : throw new InvalidOperationException($"Style guide has no lucky hint for {p}."));
    }

    public static StyleGuide Default => Embedded.Value;

    public string Version => _file.Version ?? "style-unversioned";

    public IReadOnlyDictionary<Planet, LuckyHint> Lucky { get; }

    /// <exception cref="InvalidOperationException">A required part is missing.</exception>
    public static StyleGuide Parse(string json)
    {
        var file = JsonSerializer.Deserialize<StyleFile>(json, FileOptions) ?? throw new InvalidOperationException("Style guide is empty.");
        foreach (var period in new[] { "daily", "monthly", "yearly" })
        {
            if (file.Lengths is null || !file.Lengths.ContainsKey(period))
            {
                throw new InvalidOperationException($"Style guide has no lengths for {period}.");
            }
        }

        return new StyleGuide(file);
    }

    /// <summary>Word limits (min, max) for a section; null when the style guide sets none.</summary>
    public (int Min, int Max)? Length(HoroscopePeriod period, string section)
    {
        var key = JsonNamingPolicy.CamelCase.ConvertName(period.ToString());
        return _file.Lengths!.TryGetValue(key, out var sections) && sections.TryGetValue(section, out var range) && range is [var min, var max]
            ? (min, max)
            : null;
    }

    /// <summary>Banned clichés found in <paramref name="text"/>.</summary>
    public IEnumerable<string> BannedIn(string text) => _banned.Where(b => b.Pattern.IsMatch(text)).Select(b => b.Phrase);

    /// <summary>Unsafe phrases (diagnosis, financial advice, fear, selling) found in <paramref name="text"/>.</summary>
    public IEnumerable<string> UnsafeIn(string text) => _unsafe.Where(b => b.Pattern.IsMatch(text)).Select(b => b.Phrase);

    /// <summary>The style section of a writing brief.</summary>
    public string Render(HoroscopePeriod period, ContentLanguage language)
    {
        var sb = new StringBuilder();
        sb.AppendLine("House style:");
        foreach (var line in _file.Tone ?? [])
        {
            sb.Append("- ").AppendLine(line);
        }

        if (language == ContentLanguage.Hi)
        {
            foreach (var line in _file.Hindi ?? [])
            {
                sb.Append("- ").AppendLine(line);
            }
        }

        var key = JsonNamingPolicy.CamelCase.ConvertName(period.ToString());
        sb.AppendLine("Word counts per section (min–max):");
        foreach (var (section, range) in _file.Lengths![key])
        {
            sb.Append("- ").Append(section).Append(": ").Append(range[0]).Append('–').Append(range[1]).AppendLine(" words");
        }

        sb.Append("Never use these phrases (or their forms): ").AppendJoin(", ", (_file.BannedPhrases ?? []).Select(p => p.TrimEnd('*'))).AppendLine(".");
        sb.Append("Never write about, or use the words: ").AppendJoin(", ", (_file.UnsafePhrases ?? []).Select(p => p.TrimEnd('*'))).AppendLine(".");
        sb.Append("Remedies are simple and free, for example: ").AppendJoin(" | ", _file.RemedyExamples ?? []).AppendLine();
        return sb.ToString();
    }

    /// <summary>English: whole words, case-insensitive, trailing * = any ending. Devanagari: anywhere.</summary>
    private static Regex Matcher(string phrase)
    {
        var prefix = phrase.EndsWith('*');
        var core = Regex.Escape(phrase.TrimEnd('*')).Replace("\\ ", "\\s+", StringComparison.Ordinal);
        if (DevanagariPattern().IsMatch(phrase))
        {
            return new Regex(core, RegexOptions.CultureInvariant);
        }

        var pattern = $"(?<![\\p{{L}}]){core}" + (prefix ? string.Empty : "(?![\\p{L}])");
        return new Regex(pattern, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    }

    [GeneratedRegex("[\\u0900-\\u097F]")]
    private static partial Regex DevanagariPattern();

    private sealed record StyleFile(
        [property: JsonPropertyName("version")] string? Version,
        [property: JsonPropertyName("tone")] string[]? Tone,
        [property: JsonPropertyName("hindi")] string[]? Hindi,
        [property: JsonPropertyName("lengths")] Dictionary<string, Dictionary<string, int[]>>? Lengths,
        [property: JsonPropertyName("bannedPhrases")] string[]? BannedPhrases,
        [property: JsonPropertyName("unsafePhrases")] string[]? UnsafePhrases,
        [property: JsonPropertyName("remedyExamples")] string[]? RemedyExamples,
        [property: JsonPropertyName("luckyHints")] Dictionary<string, HintFile>? LuckyHints);

    private sealed record HintFile(
        [property: JsonPropertyName("number")] int Number,
        [property: JsonPropertyName("colour")] ColourFile Colour);

    private sealed record ColourFile(
        [property: JsonPropertyName("en")] string En,
        [property: JsonPropertyName("hi")] string Hi);
}
