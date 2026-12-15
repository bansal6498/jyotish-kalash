using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.Application.Horoscopes;

/// <summary>A reason a draft cannot be published as it is.</summary>
/// <param name="Code">schema, length, banned, unsafe, script, repetition, fact, lucky, rating, keyDate.</param>
/// <param name="Section">Section it is in (or "content").</param>
/// <param name="Message">What is wrong, phrased so the writer can fix it.</param>
public sealed record QualityIssue(string Code, string Section, string Message);

/// <summary>
/// Checks a draft before it is saved: shape and lengths per period, house style (banned clichés), safety, script,
/// repetition against recent entries of the same Rashi, and a keyword fact check against the fact sheet. Pure code.
/// </summary>
public static partial class QualityChecker
{
    private static readonly JsonSerializerOptions ParseOptions = new(JsonSerializerDefaults.Web)
    {
        UnmappedMemberHandling = System.Text.Json.Serialization.JsonUnmappedMemberHandling.Disallow,
    };

    /// <summary>Parses the generator's answer (one JSON object, optionally in a code fence).</summary>
    /// <returns>The content, or null with the reason.</returns>
    public static (HoroscopeContent? Content, QualityIssue? Issue) Parse(string text)
    {
        ArgumentNullException.ThrowIfNull(text);
        var json = text.Trim();
        var fence = FencePattern().Match(json);
        if (fence.Success)
        {
            json = fence.Groups[1].Value.Trim();
        }

        try
        {
            var content = JsonSerializer.Deserialize<HoroscopeContent>(json, ParseOptions);
            return content is null ? (null, new QualityIssue("schema", "content", "The answer was empty.")) : (content, null);
        }
        catch (JsonException ex)
        {
            return (null, new QualityIssue("schema", "content", $"The answer is not the JSON object asked for ({ex.Message.Split('.')[0]})."));
        }
    }

    /// <summary>All issues of a parsed draft; empty = publishable.</summary>
    public static IReadOnlyList<QualityIssue> Check(HoroscopeContent content, WritingBrief brief, StyleGuide style, double repetitionThreshold)
    {
        ArgumentNullException.ThrowIfNull(content);
        ArgumentNullException.ThrowIfNull(brief);
        ArgumentNullException.ThrowIfNull(style);
        var issues = new List<QualityIssue>();
        Shape(content, brief, style, issues);
        foreach (var (section, text) in content.Sections())
        {
            foreach (var phrase in style.BannedIn(text))
            {
                issues.Add(new QualityIssue("banned", section, $"Uses the banned phrase \"{phrase.TrimEnd('*')}\"."));
            }

            foreach (var phrase in style.UnsafeIn(text))
            {
                issues.Add(new QualityIssue("unsafe", section, $"Uses \"{phrase.TrimEnd('*')}\", which the safety rules forbid."));
            }

            Script(section, text, brief.Language, issues);
            Facts(section, text, brief.Facts, issues);
        }

        Repetition(content, brief.Recent, repetitionThreshold, issues);
        RemedyTaken(content.Remedy, brief.RemediesTaken, issues);
        return issues;
    }

    /// <summary>Share of word triples above which a remedy counts as another Rashi's remedy reworded.</summary>
    public const double RemedyOverlapLimit = 0.5;

    /// <summary>The remedy in <paramref name="taken"/> that <paramref name="remedy"/> repeats (same words or nearly), or null.</summary>
    public static string? RemedyClash(string remedy, IReadOnlyList<string> taken)
    {
        ArgumentNullException.ThrowIfNull(remedy);
        ArgumentNullException.ThrowIfNull(taken);
        static string Plain(string s) => string.Join(' ', WordPattern().Matches(s.ToLowerInvariant()).Select(m => m.Value));
        var mine = Plain(remedy);
        return mine.Length == 0
            ? null
            : taken.FirstOrDefault(t => Plain(t) == mine || Math.Max(Overlap(remedy, t), Overlap(t, remedy)) >= RemedyOverlapLimit);
    }

    /// <summary>The remedy must not be one another Rashi already has for the same period (same words or nearly).</summary>
    private static void RemedyTaken(string remedy, IReadOnlyList<string> taken, List<QualityIssue> issues)
    {
        var clash = RemedyClash(remedy, taken);
        if (clash is not null)
        {
            issues.Add(new QualityIssue("repetition", "remedy", $"Another Rashi already has this remedy (\"{clash}\"); choose a different practice."));
        }
    }

    /// <summary>Share (0–1) of the word triples of <paramref name="text"/> that also occur in <paramref name="other"/>.</summary>
    public static double Overlap(string text, string other)
    {
        var mine = Trigrams(text);
        if (mine.Count == 0)
        {
            return 0;
        }

        var theirs = Trigrams(other);
        return (double)mine.Count(theirs.Contains) / mine.Count;
    }

    private static void Shape(HoroscopeContent c, WritingBrief brief, StyleGuide style, List<QualityIssue> issues)
    {
        var period = brief.Facts.Period;
        void Words(string section, string text, string lengthKey)
        {
            if (string.IsNullOrWhiteSpace(text))
            {
                issues.Add(new QualityIssue("schema", section, "Missing."));
                return;
            }

            if (style.Length(period, lengthKey) is { } range)
            {
                var words = WordCount(text);
                if (words < range.Min || words > range.Max)
                {
                    issues.Add(new QualityIssue("length", section, $"Has {words} words; write {range.Min}–{range.Max}."));
                }
            }
        }

        Words("overview", c.Overview, "overview");
        Words("love", c.Love, "love");
        Words("career", c.Career, "career");
        Words("money", c.Money, "money");
        Words("health", c.Health, "health");
        Words("remedy", c.Remedy, "remedy");

        if (period == HoroscopePeriod.Yearly)
        {
            if (c.LuckyNumber is not null || c.LuckyColour is not null || c.Rating is not null)
            {
                issues.Add(new QualityIssue("schema", "content", "Yearly horoscopes have no lucky number, colour or rating."));
            }

            if (c.QuarterHighlights is not { Count: 4 })
            {
                issues.Add(new QualityIssue("schema", "quarterHighlights", "Give exactly four quarter highlights."));
            }
            else
            {
                for (var i = 0; i < 4; i++)
                {
                    Words($"quarterHighlights[{i}]", c.QuarterHighlights[i], "quarter");
                }
            }
        }
        else
        {
            if (c.QuarterHighlights is { Count: > 0 })
            {
                issues.Add(new QualityIssue("schema", "quarterHighlights", "Only yearly horoscopes have quarter highlights."));
            }

            Lucky(c, brief, style, issues);
            if (c.Rating is not { } rating || rating is < 1 or > 5)
            {
                issues.Add(new QualityIssue("rating", "rating", "Give a rating from 1 to 5."));
            }
            else if (brief.SuggestedRating is { } suggested && Math.Abs(rating - suggested) > 1)
            {
                issues.Add(new QualityIssue("rating", "rating", $"Rating {rating} is too far from the suggested {suggested}."));
            }
        }

        if (period == HoroscopePeriod.Daily)
        {
            if (c.KeyDates is { Count: > 0 })
            {
                issues.Add(new QualityIssue("schema", "keyDates", "Daily horoscopes have no key dates."));
            }

            return;
        }

        var eventDates = brief.Facts.Events.Select(e => e.Date).ToHashSet();
        var keyDates = c.KeyDates ?? [];
        if (eventDates.Count > 0 && keyDates.Count == 0)
        {
            issues.Add(new QualityIssue("keyDate", "keyDates", "Give the key dates of the period's events."));
        }

        foreach (var (k, i) in keyDates.Select((k, i) => (k, i)))
        {
            if (!eventDates.Contains(k.Date))
            {
                issues.Add(new QualityIssue("keyDate", $"keyDates[{i}]", $"{k.Date:yyyy-MM-dd} has no event in the facts."));
            }

            Words($"keyDates[{i}]", k.Note, "keyDate");
        }
    }

    private static void Lucky(HoroscopeContent c, WritingBrief brief, StyleGuide style, List<QualityIssue> issues)
    {
        var hints = brief.LuckyGrahas.Select(p => style.Lucky[p]).ToList();
        if (c.LuckyNumber is not { } number || !hints.Any(h => h.Number == number))
        {
            issues.Add(new QualityIssue("lucky", "luckyNumber", $"Lucky number must be one of {string.Join(", ", hints.Select(h => h.Number))}."));
        }

        var colours = hints.Select(h => brief.Language == ContentLanguage.Hi ? h.ColourHi : h.ColourEn).ToList();
        if (c.LuckyColour is not { } colour || !colours.Any(x => string.Equals(x, colour.Trim(), StringComparison.OrdinalIgnoreCase)))
        {
            issues.Add(new QualityIssue("lucky", "luckyColour", $"Lucky colour must be one of {string.Join(", ", colours)}."));
        }
    }

    private static void Script(string section, string text, ContentLanguage language, List<QualityIssue> issues)
    {
        var devanagari = text.Count(ch => ch is >= 'ऀ' and <= 'ॿ' && char.IsLetter(ch));
        var latin = text.Count(ch => ch is (>= 'a' and <= 'z') or (>= 'A' and <= 'Z'));
        var letters = devanagari + latin;
        if (letters == 0)
        {
            return;
        }

        if (language == ContentLanguage.Hi && latin > letters * 0.1)
        {
            issues.Add(new QualityIssue("script", section, "Write in Hindi (Devanagari), not in Latin letters."));
        }
        else if (language == ContentLanguage.En && devanagari > letters * 0.1)
        {
            issues.Add(new QualityIssue("script", section, "Write in English."));
        }
    }

    /// <summary>
    /// Keyword fact check, sentence by sentence: a sentence naming one graha may only put it in signs and houses the facts
    /// give it (the Rashi's own name is always allowed); "retrograde", Sade Sati, Dhaiya, eclipses, Amavasya and Purnima
    /// may only be mentioned when the facts have them.
    /// </summary>
    private static void Facts(string section, string text, HoroscopeFactSheet facts, List<QualityIssue> issues)
    {
        foreach (var sentence in SentencePattern().Split(text).Where(s => s.Trim().Length > 0))
        {
            var grahas = Enum.GetValues<Planet>().Where(p => JyotishNames.PlanetSpellings(p).Any(n => Mentions(sentence, n))).ToList();
            var signs = Enum.GetValues<ZodiacSign>().Where(s => JyotishNames.SignSpellings(s).Any(n => Mentions(sentence, n))).ToList();
            var houses = Houses(sentence).ToList();

            if (grahas.Count > 0)
            {
                var allowedSigns = grahas.SelectMany(g => facts.SignsOf(g)).Append(facts.Rashi).ToHashSet();
                var allowedHouses = grahas.SelectMany(g => facts.HousesOf(g)).ToHashSet();
                foreach (var sign in signs.Where(s => !allowedSigns.Contains(s)))
                {
                    issues.Add(new QualityIssue("fact", section, $"Puts {Join(grahas)} in {sign}, which the facts do not give: \"{sentence.Trim()}\""));
                }

                foreach (var house in houses.Where(h => !allowedHouses.Contains(h)))
                {
                    issues.Add(new QualityIssue("fact", section, $"Puts {Join(grahas)} in house {house}, which the facts do not give: \"{sentence.Trim()}\""));
                }

                if (RetrogradePattern().IsMatch(sentence)
                    && !grahas.Any(g => g is Planet.Rahu or Planet.Ketu || facts.RetrogradeGrahas.Contains(g)))
                {
                    issues.Add(new QualityIssue("fact", section, $"Calls {Join(grahas)} retrograde, which the facts do not: \"{sentence.Trim()}\""));
                }
            }
            else
            {
                var anyHouse = facts.Transits.Select(t => t.House).Concat(facts.Events.Select(e => e.House)).ToHashSet();
                foreach (var house in houses.Where(h => !anyHouse.Contains(h)))
                {
                    issues.Add(new QualityIssue("fact", section, $"Mentions house {house}, which no graha occupies in the facts: \"{sentence.Trim()}\""));
                }
            }

            if (SadeSatiPattern().IsMatch(sentence) && !Has(facts, s => s is SaturnStatus.SadeSatiPhase1 or SaturnStatus.SadeSatiPhase2 or SaturnStatus.SadeSatiPhase3))
            {
                issues.Add(new QualityIssue("fact", section, "Mentions Sade Sati, which does not apply in the facts."));
            }

            if (DhaiyaPattern().IsMatch(sentence) && !Has(facts, s => s is SaturnStatus.DhaiyaFourth or SaturnStatus.DhaiyaEighth))
            {
                issues.Add(new QualityIssue("fact", section, "Mentions Dhaiya, which does not apply in the facts."));
            }

            if (EclipsePattern().IsMatch(sentence) && !facts.Events.Any(e => e.Kind is SkyEventKind.SolarEclipse or SkyEventKind.LunarEclipse))
            {
                issues.Add(new QualityIssue("fact", section, "Mentions an eclipse, which is not in the facts."));
            }

            if (AmavasyaPattern().IsMatch(sentence) && !facts.Events.Any(e => e.Kind == SkyEventKind.Amavasya) && facts.Panchang?.Tithi != 30)
            {
                issues.Add(new QualityIssue("fact", section, "Mentions Amavasya, which is not in the facts."));
            }

            if (PurnimaPattern().IsMatch(sentence) && !facts.Events.Any(e => e.Kind == SkyEventKind.Purnima) && facts.Panchang?.Tithi != 15)
            {
                issues.Add(new QualityIssue("fact", section, "Mentions Purnima, which is not in the facts."));
            }
        }
    }

    private static bool Has(HoroscopeFactSheet facts, Func<SaturnStatus?, bool> match) =>
        match(facts.SaturnStatus) || facts.Events.Any(e => match(e.SaturnStatusBefore) || match(e.SaturnStatusAfter));

    private static string Join(IEnumerable<Planet> grahas) => string.Join("/", grahas);

    /// <summary>Whole-word mention: no letter or vowel sign right before or after (so "बुधवार" is not "बुध").</summary>
    private static bool Mentions(string sentence, string name)
    {
        var start = 0;
        while ((start = sentence.IndexOf(name, start, StringComparison.OrdinalIgnoreCase)) >= 0)
        {
            var end = start + name.Length;
            var before = start == 0 || !IsWordChar(sentence[start - 1]);
            var after = end >= sentence.Length || !IsWordChar(sentence[end]);
            if (before && after)
            {
                return true;
            }

            start = end;
        }

        return false;
    }

    private static bool IsWordChar(char ch) =>
        char.IsLetter(ch) || CharUnicodeInfo.GetUnicodeCategory(ch) is UnicodeCategory.NonSpacingMark or UnicodeCategory.SpacingCombiningMark;

    private static IEnumerable<int> Houses(string sentence)
    {
        foreach (Match m in HouseNumberPattern().Matches(sentence))
        {
            yield return int.Parse(ToAsciiDigits(m.Groups["n"].Value), CultureInfo.InvariantCulture);
        }

        foreach (Match m in HouseWordEnPattern().Matches(sentence))
        {
            yield return JyotishNames.HouseOrdinalEn.ToList().IndexOf(m.Groups["w"].Value.ToLowerInvariant()) + 1;
        }

        foreach (Match m in HouseWordHiPattern().Matches(sentence))
        {
            yield return JyotishNames.HouseOrdinalHi.ToList().IndexOf(m.Groups["w"].Value) + 1;
        }
    }

    private static string ToAsciiDigits(string s) => new(s.Select(ch => ch is >= '०' and <= '९' ? (char)('0' + (ch - '०')) : ch).ToArray());

    private static int WordCount(string text) => WordPattern().Count(text);

    private static HashSet<string> Trigrams(string text)
    {
        var words = WordPattern().Matches(text.ToLowerInvariant()).Select(m => m.Value).ToList();
        var set = new HashSet<string>(StringComparer.Ordinal);
        for (var i = 2; i < words.Count; i++)
        {
            set.Add($"{words[i - 2]} {words[i - 1]} {words[i]}");
        }

        return set;
    }

    /// <summary>The remedy is left out: remedies come from a small traditional set and may recur.</summary>
    private static void Repetition(HoroscopeContent content, IReadOnlyList<HoroscopeContent> recent, double threshold, List<QualityIssue> issues)
    {
        static string Prose(HoroscopeContent c) => (c with { Remedy = string.Empty }).ToPlainText();
        var text = Prose(content);
        var worst = recent.Select(r => Overlap(text, Prose(r))).DefaultIfEmpty(0).Max();
        if (worst > threshold)
        {
            issues.Add(new QualityIssue("repetition", "content", $"Repeats {worst:P0} of the word sequences of a recent entry; use new themes and wording."));
        }
    }

    [GeneratedRegex(@"^```(?:json)?\s*(.*?)\s*```$", RegexOptions.Singleline)]
    private static partial Regex FencePattern();

    [GeneratedRegex(@"(?<=[.!?।])\s+|\n+")]
    private static partial Regex SentencePattern();

    [GeneratedRegex(@"[\p{L}\p{M}\p{Nd}]+")]
    private static partial Regex WordPattern();

    [GeneratedRegex(@"(?<![\p{Nd}])(?<n>1[0-2]|[1-9]|१[०-२]|[१-९])\s*(?:st|nd|rd|th|वें|वे|वाँ|वां|वीं|वी)?\s+(?:house|भाव|घर|स्थान)", RegexOptions.IgnoreCase)]
    private static partial Regex HouseNumberPattern();

    [GeneratedRegex(@"\b(?<w>first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)\s+house", RegexOptions.IgnoreCase)]
    private static partial Regex HouseWordEnPattern();

    [GeneratedRegex(@"(?<w>प्रथम|द्वितीय|तृतीय|चतुर्थ|पंचम|षष्ठ|सप्तम|अष्टम|नवम|दशम|एकादश|द्वादश)\s+(?:भाव|घर|स्थान)")]
    private static partial Regex HouseWordHiPattern();

    [GeneratedRegex(@"retrograde|वक्री", RegexOptions.IgnoreCase)]
    private static partial Regex RetrogradePattern();

    [GeneratedRegex(@"sade\s*-?\s*sati|साढ़े\s*साती|साढ़ेसाती|साढेसाती", RegexOptions.IgnoreCase)]
    private static partial Regex SadeSatiPattern();

    [GeneratedRegex(@"dhaiya|dhaiyya|ढैय्या|ढैया|कंटक\s*शनि|kantak", RegexOptions.IgnoreCase)]
    private static partial Regex DhaiyaPattern();

    // "ग्रहण" alone also means "accept", so only the eclipse phrases count.
    [GeneratedRegex(@"eclipse|सूर्य\s*ग्रहण|चंद्र\s*ग्रहण|चन्द्र\s*ग्रहण|ग्रहण\s*काल|ग्रहण\s*के\s*दिन", RegexOptions.IgnoreCase)]
    private static partial Regex EclipsePattern();

    [GeneratedRegex(@"amavasya|new moon|अमावस्या|अमावस", RegexOptions.IgnoreCase)]
    private static partial Regex AmavasyaPattern();

    [GeneratedRegex(@"purnima|full moon|पूर्णिमा|पूनम", RegexOptions.IgnoreCase)]
    private static partial Regex PurnimaPattern();
}
