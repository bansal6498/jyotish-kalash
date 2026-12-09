using System.Globalization;
using System.Text;
using System.Text.Json;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.Application.Horoscopes;

/// <summary>
/// Writer that needs no external service. It composes short, fact-true sections from phrase banks:
/// - the overview follows the Moon's house from the Rashi (daily), the Sun's (monthly) or Jupiter's and Saturn's (yearly);
/// - one highlight comes from the period's own facts: an event, Sade Sati or Dhaiya, or a graha's placement;
/// - each section's tone follows its graha's nature.
/// Choices are seeded by Rashi, date and section, so neighbouring signs and days read differently while English and
/// Hindi say the same thing. Never live: the scheduled job does not publish its texts without review.
/// </summary>
public sealed partial class OfflineTextGenerator : ITextGenerator
{
    public const string ProviderName = "offline";

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull,
    };

    public string Name => ProviderName;

    public bool IsLive => false;

    public Task<TextGenerationResult> GenerateAsync(TextGenerationRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (request.Context?.GetValueOrDefault("brief") is not WritingBrief brief || request.Context.GetValueOrDefault("style") is not StyleGuide style)
        {
            throw new TextGenerationException("The offline writer needs the brief in the request context.");
        }

        var content = new Composer(brief, style).Write();
        return Task.FromResult(new TextGenerationResult(JsonSerializer.Serialize(content, Json)));
    }

    /// <summary>One horoscope in one language.</summary>
    private sealed class Composer(WritingBrief brief, StyleGuide style)
    {
        private readonly HoroscopeFactSheet _f = brief.Facts;
        private readonly bool _hi = brief.Language == ContentLanguage.Hi;

        /// <summary>The Rashi's recent texts: lines already used there are skipped where the bank allows.</summary>
        private readonly string _recent = string.Join("\n", brief.Recent.Select(r => r.ToPlainText()));

        private HoroscopePeriod Period => _f.Period;

        public HoroscopeContent Write()
        {
            var content = new HoroscopeContent
            {
                Overview = Fit(Overview(), "overview"),
                Love = Fit(Section(LoveBank, Nature(LoveGraha), LoveGraha, "love"), "love"),
                Career = Fit(Section(CareerBank, Nature(CareerGraha), CareerGraha, "career"), "career"),
                Money = Fit(Section(MoneyBank, MoneyNature(), Planet.Jupiter, "money"), "money"),
                Health = Fit(Section(HealthBank, Nature(HealthGraha), HealthGraha, "health"), "health"),
                Remedy = Remedy(),
            };

            if (Period != HoroscopePeriod.Yearly && brief.LuckyGrahas.Count > 0)
            {
                var hint = style.Lucky[brief.LuckyGrahas[0]];
                content = content with { LuckyNumber = hint.Number, LuckyColour = _hi ? hint.ColourHi : hint.ColourEn, Rating = brief.SuggestedRating };
            }

            if (Period == HoroscopePeriod.Daily)
            {
                return content;
            }

            var keyDates = _f.Events.DistinctBy(e => (e.Date, e.Kind, e.Graha)).Take(8)
                .Select(e => new KeyDate(e.Date, Fit(EventNote(e), "keyDate"))).ToList();
            content = content with { KeyDates = keyDates };
            if (Period == HoroscopePeriod.Yearly)
            {
                content = content with { QuarterHighlights = Enumerable.Range(0, 4).Select(Quarter).ToList() };
            }

            return content;
        }

        // ---------- Which graha speaks for which section ----------

        private Planet LoveGraha => Period == HoroscopePeriod.Yearly ? Planet.Jupiter : Planet.Venus;

        private Planet CareerGraha => Period switch
        {
            HoroscopePeriod.Daily => Planet.Mercury,
            HoroscopePeriod.Monthly => Planet.Sun,
            _ => Planet.Saturn,
        };

        private Planet HealthGraha => Period == HoroscopePeriod.Yearly ? Planet.Rahu : Planet.Mars;

        private TransitFact? Transit(Planet g) => _f.Transits.FirstOrDefault(t => t.Graha == g);

        private TransitNature Nature(Planet g) => Transit(g)?.Nature ?? TransitNature.Neutral;

        /// <summary>Daily money follows the Moon: gains in the 2nd and 11th, outgoings in the 8th and 12th.</summary>
        private TransitNature MoneyNature() => Period != HoroscopePeriod.Daily || _f.MoonHouse is not { } h
            ? Nature(Planet.Jupiter)
            : h is 2 or 11 ? TransitNature.Favourable : h is 8 or 12 ? TransitNature.Challenging : TransitNature.Neutral;

        // ---------- Overview ----------

        private string Overview()
        {
            var sentences = new List<string>();
            switch (Period)
            {
                case HoroscopePeriod.Daily when _f.MoonHouse is { } house:
                    sentences.Add(Fresh(MoonBank[(int)Nature(Planet.Moon)], "moon", Planet.Moon, house).Text);
                    break;
                case HoroscopePeriod.Monthly when Transit(Planet.Sun) is { } sun:
                    sentences.Add(Fresh(SunMonthBank, "sun", Planet.Sun, sun.House).Text);
                    break;
                case HoroscopePeriod.Yearly:
                    foreach (var g in new[] { Planet.Jupiter, Planet.Saturn })
                    {
                        if (Transit(g) is { } t)
                        {
                            sentences.Add(Fresh(SlowYearBank[(int)t.Nature], $"year-{g}", g, t.House).Text);
                        }
                    }

                    break;
            }

            if (Highlight() is { } highlight)
            {
                sentences.Add(highlight);
            }

            return string.Join(" ", sentences);
        }

        /// <summary>One more fact for the overview: an event in the period, Sade Sati or Dhaiya, or a graha's placement.</summary>
        private string? Highlight()
        {
            var events = Period == HoroscopePeriod.Daily ? _f.Events.Where(e => e.Date == _f.Start).ToList() : [];
            if (events.Count > 0)
            {
                return EventNote(events[0]);
            }

            if (_f.SaturnStatus is { } saturn && Seed("saturn") % 3 == 0)
            {
                return Text(saturn switch
                {
                    SaturnStatus.DhaiyaFourth or SaturnStatus.DhaiyaEighth => ("Saturn's Dhaiya is running, so keep commitments realistic and steady.", "शनि की ढैय्या चल रही है, इसलिए वादे सोच-समझकर करें और धैर्य रखें।"),
                    _ => ("Shani's Sade Sati continues, so steady effort matters more than speed.", "शनि की साढ़ेसाती चल रही है, इसलिए जल्दबाज़ी के बजाय लगातार मेहनत करें।"),
                });
            }

            var candidates = _f.Transits.Where(t => t.Graha != Planet.Moon && t.Nature != TransitNature.Neutral)
                .Where(t => Period != HoroscopePeriod.Yearly || t.Graha is not (Planet.Jupiter or Planet.Saturn))
                .ToList();
            if (candidates.Count == 0)
            {
                return null;
            }

            var pick = candidates[Seed("highlight") % candidates.Count];
            var bank = pick.Nature == TransitNature.Favourable ? GoodPlacementBank : HardPlacementBank;
            return Fresh(bank, "highlight-text", pick.Graha, pick.House).Text;
        }

        private string MonthName(int month) => _hi
            ? $"{HindiMonths[month - 1]} में"
            : "in " + CultureInfo.InvariantCulture.DateTimeFormat.GetMonthName(month);

        private string EventNote(RashiEvent e, string? when = null)
        {
            var (en, hi) = e.Kind switch
            {
                SkyEventKind.SignChange or SkyEventKind.Sankranti => ("{G} moves into your {ord} house {when}, turning attention to {theme}.", "{when} {g} आपके {ord} भाव में प्रवेश कर रहे हैं, अब {theme} पर ध्यान बढ़ेगा।"),
                SkyEventKind.RetrogradeStart => ("{G} turns retrograde, so review plans before you start anything new.", "{g} वक्री हो रहे हैं, इसलिए नया काम शुरू करने से पहले योजना दोबारा देखें।"),
                SkyEventKind.DirectStart => ("{G} turns direct, and delayed matters can start moving again.", "{g} मार्गी हो रहे हैं, रुके हुए काम फिर गति पकड़ सकते हैं।"),
                SkyEventKind.Amavasya => ("It is Amavasya, a quiet time for rest, prayer and planning.", "अमावस्या है, आराम, पूजा-पाठ और योजना बनाने का शांत समय।"),
                SkyEventKind.Purnima => ("It is Purnima, a good time for gratitude and charity.", "पूर्णिमा है, कृतज्ञता और दान-पुण्य के लिए अच्छा समय।"),
                SkyEventKind.SolarEclipse => ("A solar eclipse falls on this day; keep the day calm and simple.", "इस दिन सूर्य ग्रहण है; दिन को शांत और सरल रखें।"),
                _ => ("A lunar eclipse falls on this day; keep the evening calm and simple.", "इस दिन चंद्र ग्रहण है; शाम को शांत और सरल रखें।"),
            };
            when ??= Period == HoroscopePeriod.Daily ? null : (_hi ? "इस दिन" : "on this day");
            return Fill(_hi ? hi : en, e.Graha, e.House, when);
        }

        private string Quarter(int quarter)
        {
            string[] namesEn = ["January to March", "April to June", "July to September", "October to December"];
            string[] namesHi = ["जनवरी से मार्च", "अप्रैल से जून", "जुलाई से सितंबर", "अक्टूबर से दिसंबर"];
            var changes = _f.Events.Where(e => (e.Date.Month - 1) / 3 == quarter && e.Kind == SkyEventKind.SignChange).ToList();
            var lead = _hi ? $"{namesHi[quarter]}:" : $"{namesEn[quarter]}:";
            var body = changes.Count > 0
                ? string.Join(" ", changes.Take(2).Select(e => EventNote(e, MonthName(e.Date.Month))))
                : Text(Pick(QuietQuarterBank, $"quarter-{quarter}"));
            return Fit($"{lead} {body}", "quarter");
        }

        private string Section((string En, string Hi)[][] bank, TransitNature nature, Planet graha, string slot)
        {
            var house = Transit(graha)?.House ?? 1;
            var options = bank[(int)nature];
            var first = Fresh(options, slot, graha, house);
            if (Period == HoroscopePeriod.Daily)
            {
                return first.Text;
            }

            // Longer periods get a second, different line from the same bank.
            var second = Fresh(options, slot + "-2", graha, house, first.Index);
            return first.Text + " " + second.Text;
        }

        private string Remedy()
        {
            // The hardest-placed graha gets the remedy; slow ones first, then the Rashi lord.
            Planet[] order = [Planet.Saturn, Planet.Rahu, Planet.Ketu, Planet.Mars, Planet.Sun, Planet.Jupiter, Planet.Mercury, Planet.Venus, Planet.Moon];
            var hard = order.Where(g => Nature(g) == TransitNature.Challenging).ToList();
            var graha = hard.Count > 0 ? hard[Seed("remedy-graha") % Math.Min(hard.Count, 3)] : Zodiac.LordOf(_f.Rashi);
            var seeded = Text(Pick(RemedyBank[graha], "remedy"));
            if (QualityChecker.RemedyClash(seeded, brief.RemediesTaken) is null)
            {
                return seeded;
            }

            // Another Rashi already has it: the next free line, from the same graha first, then the other challenged
            // ones, then any graha.
            var candidates = new[] { graha }.Concat(hard).Concat(order).Distinct()
                .SelectMany(g => RemedyBank[g].Select(Text));
            return candidates.FirstOrDefault(r => QualityChecker.RemedyClash(r, brief.RemediesTaken) is null) ?? seeded;
        }

        // ---------- Helpers ----------

        /// <summary>Adds short general tips until the section reaches its minimum word count.</summary>
        private string Fit(string text, string section)
        {
            var result = text.Trim();
            if (style.Length(Period, section) is not { } range)
            {
                return result;
            }

            var start = Seed($"tips-{section}");
            for (var i = 0; Words(result) < range.Min && i < TipBank.Length; i++)
            {
                result += " " + Text(TipBank[(start + i) % TipBank.Length]);
            }

            return result;
        }

        /// <summary>
        /// The seeded line of the bank, or the next one along when the Rashi's recent texts already have it
        /// (falls back to the seeded line when every line was used).
        /// </summary>
        private (int Index, string Text) Fresh((string En, string Hi)[] bank, string slot, Planet graha, int house, int skip = -1)
        {
            var start = Seed(slot) % bank.Length;
            (int Index, string Text)? fallback = null;
            for (var i = 0; i < bank.Length; i++)
            {
                var index = (start + i) % bank.Length;
                if (index == skip)
                {
                    continue;
                }

                var text = Fill(bank[index], graha, house);
                fallback ??= (index, text);
                if (!_recent.Contains(text, StringComparison.Ordinal))
                {
                    return (index, text);
                }
            }

            return fallback ?? (start, Fill(bank[start], graha, house));
        }

        private (string En, string Hi) Pick((string En, string Hi)[] bank, string slot) => bank[Seed(slot) % bank.Length];

        private string Text((string En, string Hi) phrase) => _hi ? phrase.Hi : phrase.En;

        private string Fill((string En, string Hi) phrase, Planet graha, int house, string? when = null) =>
            Fill(Text(phrase), graha, house, when);

        private string Fill(string text, Planet graha, int house, string? when = null)
        {
            var theme = _hi ? ThemeHi[house - 1] : ThemeEn[house - 1];
            var g = JyotishNames.Planet(graha, brief.Language);
            var result = text
                .Replace("{when}", when ?? When, StringComparison.Ordinal)
                .Replace("{ord}", _hi ? JyotishNames.HouseOrdinalHi[house - 1] : JyotishNames.HouseOrdinalEn[house - 1], StringComparison.Ordinal)
                .Replace("{Theme}", Capital(theme), StringComparison.Ordinal)
                .Replace("{theme}", theme, StringComparison.Ordinal)
                .Replace("{G}", Article(g, graha, "The "), StringComparison.Ordinal)
                .Replace("{g}", Article(g, graha, "the "), StringComparison.Ordinal);
            return Capital(result);
        }

        /// <summary>English needs "the Sun", "the Moon"; other grahas and Hindi take no article.</summary>
        private string Article(string name, Planet graha, string article) =>
            _hi || graha is not (Planet.Sun or Planet.Moon) ? name : article + name;

        private string When => (Period, _hi) switch
        {
            (HoroscopePeriod.Daily, false) => "today",
            (HoroscopePeriod.Monthly, false) => "this month",
            (_, false) => "this year",
            (HoroscopePeriod.Daily, true) => "आज",
            (HoroscopePeriod.Monthly, true) => "इस महीने",
            _ => "इस वर्ष",
        };

        /// <summary>Stable choice per Rashi, period start and slot (both languages get the same one).</summary>
        private int Seed(string slot)
        {
            var key = string.Create(CultureInfo.InvariantCulture, $"{_f.Rashi}|{_f.Period}|{_f.Start:yyyy-MM-dd}|{slot}");
            var hash = 2166136261u;
            foreach (var ch in key)
            {
                hash = unchecked((hash ^ ch) * 16777619u);
            }

            return (int)(hash % int.MaxValue);
        }

        private static string Capital(string s) => s.Length == 0 || !char.IsLower(s[0]) ? s : char.ToUpperInvariant(s[0]) + s[1..];

        private static int Words(string text) => text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries).Length;
    }
}
