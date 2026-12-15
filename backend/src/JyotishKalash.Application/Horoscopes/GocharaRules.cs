using System.Text.Json;
using System.Text.Json.Serialization;
using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.Application.Horoscopes;

/// <summary>How a transit reads for a Rashi.</summary>
public enum TransitNature
{
    Favourable,
    Neutral,
    Challenging,
}

/// <summary>
/// The Gochara lookup table (<c>Horoscopes/Data/gochara-rules.json</c>, embedded): favourable and neutral houses from the
/// Moon sign per graha. Everything not listed is challenging.
/// </summary>
public sealed class GocharaRules
{
    private const string ResourceName = "JyotishKalash.Application.Horoscopes.Data.gochara-rules.json";

    private static readonly Lazy<GocharaRules> Embedded = new(() =>
    {
        using var stream = typeof(GocharaRules).Assembly.GetManifestResourceStream(ResourceName)
            ?? throw new InvalidOperationException($"Embedded resource {ResourceName} is missing.");
        using var reader = new StreamReader(stream);
        return Parse(reader.ReadToEnd());
    });

    private static readonly JsonSerializerOptions FileOptions = new(JsonSerializerDefaults.Web)
    {
        ReadCommentHandling = JsonCommentHandling.Skip,
        AllowTrailingCommas = true,
    };

    private readonly Dictionary<Planet, (HashSet<int> Favourable, HashSet<int> Neutral)> _table;

    private GocharaRules(string version, Dictionary<Planet, (HashSet<int>, HashSet<int>)> table)
    {
        Version = version;
        _table = table;
    }

    /// <summary>The shipped table.</summary>
    public static GocharaRules Default => Embedded.Value;

    /// <summary>Stored with every fact sheet, so a changed table is visible in old entries.</summary>
    public string Version { get; }

    /// <summary>Parses and checks a table (all nine grahas, houses 1–12, no house both favourable and neutral).</summary>
    /// <exception cref="InvalidOperationException">The table is incomplete or inconsistent.</exception>
    public static GocharaRules Parse(string json)
    {
        var file = JsonSerializer.Deserialize<RulesFile>(json, FileOptions) ?? throw new InvalidOperationException("Gochara rules are empty.");

        var table = new Dictionary<Planet, (HashSet<int>, HashSet<int>)>();
        foreach (var planet in Enum.GetValues<Planet>())
        {
            var key = JsonNamingPolicy.CamelCase.ConvertName(planet.ToString());
            if (file.Grahas is null || !file.Grahas.TryGetValue(key, out var entry))
            {
                throw new InvalidOperationException($"Gochara rules have no entry for {planet}.");
            }

            var favourable = (entry.Favourable ?? []).ToHashSet();
            var neutral = (entry.Neutral ?? []).ToHashSet();
            if (favourable.Concat(neutral).Any(h => h is < 1 or > 12))
            {
                throw new InvalidOperationException($"Gochara rules for {planet} have a house outside 1–12.");
            }

            if (favourable.Overlaps(neutral))
            {
                throw new InvalidOperationException($"Gochara rules for {planet} list a house as both favourable and neutral.");
            }

            table[planet] = (favourable, neutral);
        }

        return new GocharaRules(string.IsNullOrWhiteSpace(file.Version) ? "gochara-unversioned" : file.Version, table);
    }

    /// <summary>Nature of <paramref name="planet"/> transiting <paramref name="houseFromMoon"/> (1–12).</summary>
    public TransitNature Nature(Planet planet, int houseFromMoon)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(houseFromMoon, 1);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(houseFromMoon, 12);
        var (favourable, neutral) = _table[planet];
        var nature = favourable.Contains(houseFromMoon) ? TransitNature.Favourable
            : neutral.Contains(houseFromMoon) ? TransitNature.Neutral
            : TransitNature.Challenging;
        return ApplyVedha(planet, houseFromMoon, nature);
    }

    /// <summary>
    /// EXTENSION POINT (Vedha, not in v1): a favourable transit is obstructed when another graha occupies its Vedha house
    /// (e.g. Sun in 3 obstructed from 9). Implementing it needs the other grahas' houses passed in here; today the nature
    /// is returned unchanged.
    /// </summary>
    private static TransitNature ApplyVedha(Planet planet, int houseFromMoon, TransitNature nature)
    {
        _ = planet;
        _ = houseFromMoon;
        return nature;
    }

    private sealed record RulesFile(
        [property: JsonPropertyName("version")] string? Version,
        [property: JsonPropertyName("grahas")] Dictionary<string, RulesEntry>? Grahas);

    private sealed record RulesEntry(
        [property: JsonPropertyName("favourable")] int[]? Favourable,
        [property: JsonPropertyName("neutral")] int[]? Neutral);
}
