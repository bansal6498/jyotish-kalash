using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.Application.Horoscopes;

/// <summary>
/// Everything one horoscope is written from: the fact sheet, language, recent entries of the same Rashi, the lucky hints
/// and the suggested rating (both worked out here from the facts, so the writer never invents them).
/// </summary>
public sealed record WritingBrief(
    HoroscopeFactSheet Facts,
    ContentLanguage Language,
    IReadOnlyList<HoroscopeContent> Recent,
    IReadOnlyList<Planet> LuckyGrahas,
    int? SuggestedRating)
{
    private static readonly Planet[] VaraLords = [Planet.Sun, Planet.Moon, Planet.Mars, Planet.Mercury, Planet.Jupiter, Planet.Venus, Planet.Saturn];

    /// <summary>Order in which challenged grahas are offered for the remedy: slow ones first (as the offline writer does).</summary>
    private static readonly Planet[] RemedyOrder = [Planet.Saturn, Planet.Rahu, Planet.Ketu, Planet.Mars, Planet.Sun, Planet.Jupiter, Planet.Mercury, Planet.Venus, Planet.Moon];

    /// <summary>Remedies other Rashis already have for the same period and date, in this language: this one must differ.</summary>
    public IReadOnlyList<string> RemediesTaken { get; init; } = [];

    /// <summary>
    /// Up to four traditional remedies (from the shared remedy bank) for <see cref="RemedyGrahas"/> that no other Rashi has
    /// yet; when those are all taken, free ones of the other grahas.
    /// </summary>
    public IReadOnlyList<string> RemedyOptions =>
        RemedyGrahas.Concat(RemedyOrder).Distinct()
            .SelectMany(g => OfflineTextGenerator.RemediesFor(g, Language))
            .Where(r => QualityChecker.RemedyClash(r, RemediesTaken) is null)
            .Take(4)
            .ToList();

    /// <summary>Grahas the remedy should address: up to three challenged ones, slow first; else the Rashi lord.</summary>
    public IReadOnlyList<Planet> RemedyGrahas
    {
        get
        {
            var hard = RemedyOrder.Where(g => Facts.Transits.Any(t => t.Graha == g && t.Nature == TransitNature.Challenging)).Take(3).ToList();
            return hard.Count > 0 ? hard : [Zodiac.LordOf(Facts.Rashi)];
        }
    }

    /// <summary>Weights for the suggested rating: the Moon sets the day; slow grahas weigh more over a month.</summary>
    private static readonly Dictionary<Planet, double> RatingWeights = new()
    {
        [Planet.Sun] = 1,
        [Planet.Moon] = 2,
        [Planet.Mars] = 1,
        [Planet.Mercury] = 1,
        [Planet.Jupiter] = 1.5,
        [Planet.Venus] = 1,
        [Planet.Saturn] = 1.5,
        [Planet.Rahu] = 0.5,
        [Planet.Ketu] = 0.5,
    };

    /// <param name="facts">The Rashi's fact sheet.</param>
    /// <param name="language">Output language.</param>
    /// <param name="recent">Recent entries of the same Rashi.</param>
    /// <param name="remediesTaken">Remedies other Rashis already have for this period and date, in this language.</param>
    public static WritingBrief For(HoroscopeFactSheet facts, ContentLanguage language, IReadOnlyList<HoroscopeContent> recent, IReadOnlyList<string>? remediesTaken = null)
    {
        ArgumentNullException.ThrowIfNull(facts);
        var rashiLord = Zodiac.LordOf(facts.Rashi);
        Planet[] candidates = facts.Period switch
        {
            HoroscopePeriod.Daily => [VaraLords[(int)facts.Start.DayOfWeek], rashiLord, Zodiac.LordOf(facts.Transits.First(t => t.Graha == Planet.Moon).Sign)],
            HoroscopePeriod.Monthly => [rashiLord, Zodiac.LordOf(facts.Transits.First(t => t.Graha == Planet.Sun).Sign)],
            _ => [],
        };

        // One graha per Rashi and period, rotating with the date so neighbouring signs and days differ.
        IReadOnlyList<Planet> lucky = candidates.Length == 0
            ? []
            : [candidates[(facts.Start.DayNumber + (int)facts.Rashi) % candidates.Length]];
        return new WritingBrief(facts, language, recent, lucky, facts.Period == HoroscopePeriod.Yearly ? null : Rating(facts))
        {
            RemediesTaken = remediesTaken ?? [],
        };
    }

    /// <summary>1–5 from the weighted balance of favourable and challenging transits.</summary>
    public static int Rating(HoroscopeFactSheet facts)
    {
        ArgumentNullException.ThrowIfNull(facts);
        var total = 0.0;
        var score = 0.0;
        foreach (var t in facts.Transits)
        {
            var w = RatingWeights[t.Graha];
            total += w;
            score += w * (t.Nature switch { TransitNature.Favourable => 1, TransitNature.Challenging => -1, _ => 0 });
        }

        return total == 0 ? 3 : Math.Clamp((int)Math.Round(3 + (2 * score / total), MidpointRounding.AwayFromZero), 1, 5);
    }

    public string SchemaName => $"rashiphal_{Facts.Period.ToString().ToLowerInvariant()}";

    /// <summary>The request sent to the text generator.</summary>
    public TextGenerationRequest ToRequest(StyleGuide style, IReadOnlyList<QualityIssue> feedback)
    {
        ArgumentNullException.ThrowIfNull(style);
        ArgumentNullException.ThrowIfNull(feedback);
        return new TextGenerationRequest(
            Instructions(style),
            Input(style, feedback),
            SchemaName,
            Schema().ToJsonString(),
            new Dictionary<string, object> { ["brief"] = this, ["style"] = style });
    }

    private string Instructions(StyleGuide style)
    {
        var period = Facts.Period.ToString().ToLowerInvariant();
        var language = Language == ContentLanguage.Hi ? "Hindi (Devanagari script)" : "English";
        var sb = new StringBuilder();
        sb.AppendLine(CultureInfo.InvariantCulture, $"You write the {period} Vedic Rashiphal (Moon-sign horoscope) for one Rashi, in {language}, for the Jyotish Kalash app.");
        sb.AppendLine("Rules:");
        sb.AppendLine("- Use ONLY the facts given (sidereal zodiac, Lahiri ayanamsa, houses counted from the Moon sign). Never state a planetary position, sign, house, retrograde, combustion, eclipse, Sade Sati or date that is not in the facts. You may leave any fact out.");
        sb.AppendLine("- 'favourable', 'neutral' and 'challenging' are the classical Gochara results; turn them into practical, balanced guidance, never into fixed predictions.");
        sb.AppendLine("- No medical diagnoses or advice to change treatment; no specific financial, investment or trading advice; nothing about death, accidents or other frightening outcomes; never suggest buying gemstones, paid pujas or any product or service.");
        sb.AppendLine("- Do not repeat the themes, openings or phrases of the recent entries shown; each entry should read fresh.");
        sb.AppendLine("- remedy: take one of remedyOptions (you may reword it slightly; these are traditional remedies for the grahas in remedyGrahas that no other Rashi has yet). It must differ from every remedy in remediesOfOtherSigns in its practice, not just its wording.");
        if (LuckyGrahas.Count > 0)
        {
            sb.AppendLine("- luckyNumber and luckyColour must be the number and colour of one of the lucky grahas given.");
        }

        if (SuggestedRating is { } rating)
        {
            sb.AppendLine(CultureInfo.InvariantCulture, $"- rating (1–5) must be {rating}, or one step either side if the text clearly warrants it.");
        }

        if (Facts.Period != HoroscopePeriod.Daily)
        {
            sb.AppendLine("- keyDates: only dates that have an event in the facts, within the period, in yyyy-MM-dd, oldest first.");
        }

        if (Facts.Period == HoroscopePeriod.Yearly)
        {
            sb.AppendLine("- quarterHighlights: exactly four items, for January–March, April–June, July–September and October–December.");
        }

        sb.AppendLine("- Reply with one JSON object matching the schema, nothing else.");
        sb.Append(style.Render(Facts.Period, Language));
        return sb.ToString();
    }

    private string Input(StyleGuide style, IReadOnlyList<QualityIssue> feedback)
    {
        var input = new JsonObject
        {
            ["task"] = $"{Facts.Period} Rashiphal for {JyotishNames.Sign(Facts.Rashi, ContentLanguage.En)}, {Facts.Start:yyyy-MM-dd} to {Facts.End:yyyy-MM-dd}, language {Language.ToString().ToLowerInvariant()}",
            ["facts"] = JsonSerializer.SerializeToNode(Facts, AstroJson.Options),
            ["names"] = Names(),
        };
        if (LuckyGrahas.Count > 0)
        {
            input["luckyGrahas"] = new JsonArray(LuckyGrahas.Select(p =>
            {
                var hint = style.Lucky[p];
                return (JsonNode)new JsonObject
                {
                    ["graha"] = JyotishNames.Planet(p, Language),
                    ["number"] = hint.Number,
                    ["colour"] = Language == ContentLanguage.Hi ? hint.ColourHi : hint.ColourEn,
                };
            }).ToArray());
        }

        if (SuggestedRating is { } rating)
        {
            input["suggestedRating"] = rating;
        }

        input["remedyGrahas"] = new JsonArray(RemedyGrahas.Select(p => (JsonNode)JyotishNames.Planet(p, Language)).ToArray());
        input["remedyOptions"] = new JsonArray(RemedyOptions.Select(r => (JsonNode)r).ToArray());
        if (RemediesTaken.Count > 0)
        {
            input["remediesOfOtherSigns"] = new JsonArray(RemediesTaken.Select(r => (JsonNode)r).ToArray());
        }

        input["recentEntries"] = new JsonArray(Recent.Select(r => (JsonNode)Truncate(r.ToPlainText(), 700)).ToArray());
        if (feedback.Count > 0)
        {
            input["fixFromPreviousDraft"] = new JsonArray(feedback.Select(f => (JsonNode)$"{f.Section}: {f.Message}").ToArray());
        }

        return input.ToJsonString(new JsonSerializerOptions { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping });
    }

    /// <summary>Display names (in the output language) for every value the facts use.</summary>
    private JsonObject Names()
    {
        var signs = new JsonObject();
        foreach (var s in Enum.GetValues<ZodiacSign>())
        {
            signs[JsonNamingPolicy.CamelCase.ConvertName(s.ToString())] = JyotishNames.Sign(s, Language);
        }

        var grahas = new JsonObject();
        foreach (var p in Enum.GetValues<Planet>())
        {
            grahas[JsonNamingPolicy.CamelCase.ConvertName(p.ToString())] = JyotishNames.Planet(p, Language);
        }

        var nakshatras = new JsonObject();
        foreach (var n in Facts.Transits.Select(t => t.Nakshatra).Append(Facts.MoonNakshatra ?? Facts.Transits[0].Nakshatra).Distinct())
        {
            nakshatras[JsonNamingPolicy.CamelCase.ConvertName(n.ToString())] = JyotishNames.Nakshatra(n, Language);
        }

        return new JsonObject { ["signs"] = signs, ["grahas"] = grahas, ["nakshatras"] = nakshatras };
    }

    /// <summary>JSON Schema of the output for this period.</summary>
    public JsonObject Schema()
    {
        static JsonObject Str() => new() { ["type"] = "string" };
        var properties = new JsonObject
        {
            ["overview"] = Str(),
            ["love"] = Str(),
            ["career"] = Str(),
            ["money"] = Str(),
            ["health"] = Str(),
            ["remedy"] = Str(),
        };
        if (Facts.Period != HoroscopePeriod.Yearly)
        {
            properties["luckyNumber"] = new JsonObject { ["type"] = "integer", ["minimum"] = 1, ["maximum"] = 9 };
            properties["luckyColour"] = Str();
            properties["rating"] = new JsonObject { ["type"] = "integer", ["minimum"] = 1, ["maximum"] = 5 };
        }

        if (Facts.Period != HoroscopePeriod.Daily)
        {
            properties["keyDates"] = new JsonObject
            {
                ["type"] = "array",
                ["items"] = new JsonObject
                {
                    ["type"] = "object",
                    ["properties"] = new JsonObject { ["date"] = new JsonObject { ["type"] = "string", ["description"] = "yyyy-MM-dd" }, ["note"] = Str() },
                    ["required"] = new JsonArray("date", "note"),
                    ["additionalProperties"] = false,
                },
            };
        }

        if (Facts.Period == HoroscopePeriod.Yearly)
        {
            properties["quarterHighlights"] = new JsonObject { ["type"] = "array", ["items"] = Str(), ["minItems"] = 4, ["maxItems"] = 4 };
        }

        return new JsonObject
        {
            ["type"] = "object",
            ["properties"] = properties,
            ["required"] = new JsonArray(properties.Select(p => (JsonNode)p.Key).ToArray()),
            ["additionalProperties"] = false,
        };
    }

    private static string Truncate(string text, int max) => text.Length <= max ? text : text[..max] + "…";
}
