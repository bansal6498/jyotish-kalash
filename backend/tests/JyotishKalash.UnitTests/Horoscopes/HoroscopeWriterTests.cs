using System.Net;
using System.Text;
using System.Text.Json;
using JyotishKalash.Application.Horoscopes;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Infrastructure.ContentGeneration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace JyotishKalash.UnitTests.Horoscopes;

public sealed class HoroscopeWriterTests
{
    private static readonly DateOnly Day = new(2026, 12, 10); // a Thursday
    private static readonly StyleGuide Style = StyleGuide.Default;

    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;

    /// <summary>Aries on the default sky: Moon 4th, Mercury 8th (favourable), Saturn 12th (Sade Sati phase 1).</summary>
    private static HoroscopeFactSheet Daily(ZodiacSign rashi = ZodiacSign.Aries) =>
        GocharaEngine.Daily(rashi, SkyBuilder.Snapshot(Day), [], new DayPanchang(DayOfWeek.Thursday, 6, Paksha.Krishna, Yoga.Shubha, Karana.Bava, true), Nakshatra.Pushya, GocharaRules.Default, "ref");

    private static HoroscopeFactSheet Monthly()
    {
        var start = new DateOnly(2027, 1, 1);
        var events = new[]
        {
            new SkyEvent(start.AddDays(4), default, SkyEventKind.Amavasya, Planet.Moon, ZodiacSign.Sagittarius),
            new SkyEvent(start.AddDays(12), default, SkyEventKind.SignChange, Planet.Mars, ZodiacSign.Capricorn),
            new SkyEvent(start.AddDays(14), default, SkyEventKind.Sankranti, Planet.Sun, ZodiacSign.Capricorn),
        };
        var first = SkyBuilder.Snapshot(start);
        return GocharaEngine.Period(ZodiacSign.Aries, HoroscopePeriod.Monthly, start, start.AddMonths(1).AddDays(-1), first, [first], events, GocharaRules.Default, "ref");
    }

    private static HoroscopeFactSheet Yearly()
    {
        var start = new DateOnly(2027, 1, 1);
        var events = new[]
        {
            new SkyEvent(new DateOnly(2027, 3, 2), default, SkyEventKind.SignChange, Planet.Jupiter, ZodiacSign.Leo),
            new SkyEvent(new DateOnly(2027, 2, 6), default, SkyEventKind.SolarEclipse, Planet.Moon, ZodiacSign.Capricorn),
            new SkyEvent(new DateOnly(2027, 6, 3), default, SkyEventKind.SignChange, Planet.Saturn, ZodiacSign.Aries),
        };
        var first = SkyBuilder.Snapshot(start);
        return GocharaEngine.Period(ZodiacSign.Aries, HoroscopePeriod.Yearly, start, start.AddYears(1).AddDays(-1), first, [first], events, GocharaRules.Default, "ref");
    }

    private static HoroscopeWriter Writer(ITextGenerator generator, int maxRewrites = 2) =>
        new(generator, Options.Create(new HoroscopeOptions { MaxRewrites = maxRewrites }), NullLogger<HoroscopeWriter>.Instance);

    private static async Task<HoroscopeContent> OfflineAsync(HoroscopeFactSheet facts, ContentLanguage language)
    {
        var result = await new OfflineTextGenerator().GenerateAsync(WritingBrief.For(facts, language, []).ToRequest(Style, []), CancellationToken.None);
        Assert.Null(result.Usage);
        return QualityChecker.Parse(result.Text).Content!;
    }

    public static TheoryData<string, ContentLanguage> PeriodsAndLanguages() => new()
    {
        { "daily", ContentLanguage.En }, { "daily", ContentLanguage.Hi },
        { "monthly", ContentLanguage.En }, { "monthly", ContentLanguage.Hi },
        { "yearly", ContentLanguage.En }, { "yearly", ContentLanguage.Hi },
    };

    [Theory]
    [MemberData(nameof(PeriodsAndLanguages))]
    public async Task Offline_writer_passes_every_check(string period, ContentLanguage language)
    {
        var facts = period switch { "daily" => Daily(), "monthly" => Monthly(), _ => Yearly() };

        var result = await Writer(new OfflineTextGenerator()).WriteAsync(facts, language, [], _ct);

        Assert.True(result.Passed, string.Join("\n", result.Issues.Select(i => $"{i.Code} {i.Section}: {i.Message}")));
        Assert.Equal(1, result.Attempts);
    }

    [Fact]
    public void Hindi_brief_uses_hindi_names_and_the_style_guide()
    {
        var request = WritingBrief.For(Daily(), ContentLanguage.Hi, []).ToRequest(Style, []);

        Assert.Contains("Hindi (Devanagari script)", request.Instructions, StringComparison.Ordinal);
        Assert.Contains("मेष", request.Input, StringComparison.Ordinal);
        Assert.Contains("शनि", request.Input, StringComparison.Ordinal);
        Assert.Contains("पुष्य", request.Input, StringComparison.Ordinal);
        Assert.Contains("journey", request.Instructions, StringComparison.Ordinal); // banned list is in the brief
        using var schema = JsonDocument.Parse(request.JsonSchema);
        Assert.Contains("luckyNumber", schema.RootElement.GetProperty("required").EnumerateArray().Select(e => e.GetString()));
    }

    [Fact]
    public async Task Repetitive_draft_is_rewritten_with_the_reason()
    {
        var good = await OfflineAsync(Daily(), ContentLanguage.En);
        var recent = new[] { good }; // the same text was used recently
        var fresh = good with
        {
            Overview = "The Moon moves through your 4th house today, a placement that asks for patience. Mercury in your 8th house helps you research, read and quietly sort out paperwork. Give yourself time for a slow start and pick the two tasks that truly need you.",
            Love = "Venus in your 7th house asks you to be patient with moods at home. A short evening walk together could ease any small tension and help you both relax.",
            Career = "Clear notes and a tidy desk will help you more than long meetings today. Reply to pending messages before noon and keep the afternoon for focused work on one thing.",
            Money = "Look over this week's bills and set aside a small amount for the month ahead. A simple list of fixed costs can bring real peace of mind this evening.",
            Health = "Stretch for ten minutes after waking and step outside for fresh air at lunch. Warm food and an early night will keep your energy even and your mind calm.",
        };
        var generator = new ScriptedGenerator(Serialize(good), Serialize(fresh));

        var result = await Writer(generator).WriteAsync(Daily(), ContentLanguage.En, recent, _ct);

        Assert.True(result.Passed, string.Join("\n", result.Issues.Select(i => i.Message)));
        Assert.Equal(2, result.Attempts);
        Assert.Equal(2, generator.Requests.Count);
        Assert.DoesNotContain("fixFromPreviousDraft", generator.Requests[0].Input, StringComparison.Ordinal);
        Assert.Contains("fixFromPreviousDraft", generator.Requests[1].Input, StringComparison.Ordinal);
        Assert.Contains("Repeats", generator.Requests[1].Input, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Draft_that_keeps_failing_is_left_for_review_after_two_rewrites()
    {
        var generator = new ScriptedGenerator("not json", "{\"overview\": \"x\"}", "still not json");

        var result = await Writer(generator).WriteAsync(Daily(), ContentLanguage.En, [], _ct);

        Assert.False(result.Passed);
        Assert.Equal(3, result.Attempts);
        Assert.Equal(3, generator.Requests.Count);
        Assert.Equal("schema", result.Issues.Single().Code);
        Assert.NotNull(result.Content); // the parseable second draft is kept for the reviewer
    }

    [Fact]
    public async Task Generator_failure_counts_as_an_attempt()
    {
        var good = await OfflineAsync(Daily(), ContentLanguage.En);
        var generator = new ScriptedGenerator(null, Serialize(good));

        var result = await Writer(generator).WriteAsync(Daily(), ContentLanguage.En, [], _ct);

        Assert.True(result.Passed);
        Assert.Equal(2, result.Attempts);
    }

    [Fact]
    public async Task Usage_adds_up_over_every_call_including_failed_ones()
    {
        var good = await OfflineAsync(Daily(), ContentLanguage.En);
        var generator = new ScriptedGenerator(null, "not json", Serialize(good));

        var result = await Writer(generator).WriteAsync(Daily(), ContentLanguage.En, [], _ct);

        Assert.True(result.Passed);
        var usage = Assert.IsType<GenerationUsage>(result.Usage);
        Assert.Equal((3, 200L, 100L, true), (usage.Calls, usage.InputTokens, usage.OutputTokens, usage.Reported));
    }

    // ---------- Quality checks ----------

    [Theory]
    [InlineData("Saturn in your 12th house asks for patience.", null)]
    [InlineData("Saturn in your 5th house asks for patience.", "fact")]
    [InlineData("With Saturn moving through Pisces, slow down.", null)]
    [InlineData("With Saturn moving through Gemini, slow down.", "fact")]
    [InlineData("Mercury turns retrograde, so re-read messages.", "fact")]
    [InlineData("Your Sade Sati has begun, so keep routines steady.", null)]
    [InlineData("The coming eclipse calls for calm.", "fact")]
    [InlineData("Embracing change will help you.", "banned")]
    [InlineData("Good cooperation with colleagues helps.", null)]
    [InlineData("A diagnosis is not needed; just rest.", "unsafe")]
    [InlineData("Consider gemstones for luck.", "unsafe")]
    [InlineData("शनि आपकी राशि से 12वें भाव में है, इसलिए धैर्य रखें।", "script")]
    public void English_overview_checks(string overview, string? expectedCode)
    {
        var codes = OverviewIssues(Daily(), ContentLanguage.En, overview);

        if (expectedCode is null)
        {
            Assert.Empty(codes);
        }
        else
        {
            Assert.Contains(expectedCode, codes);
        }
    }

    [Theory]
    [InlineData("शनि आपकी राशि से 12वें भाव में है, इसलिए धैर्य रखें।", null)]
    [InlineData("शनि आपकी राशि से 5वें भाव में है, इसलिए धैर्य रखें।", "fact")]
    [InlineData("शनि आपकी राशि से पंचम भाव में है, इसलिए धैर्य रखें।", "fact")]
    [InlineData("गुरु आपकी राशि से चतुर्थ भाव में है, जिससे घर में शांति रहेगी।", null)]
    [InlineData("बुधवार को मीन राशि वाले मित्र से बात करें।", null)] // बुधवार is not बुध, and no graha is placed
    [InlineData("बुध वक्री है, इसलिए संदेश दोबारा पढ़ें।", "fact")]
    [InlineData("इस समय साढ़ेसाती का प्रभाव है, धैर्य रखें।", null)]
    [InlineData("सलाह को ग्रहण करें और आगे बढ़ें।", null)] // "accept", not an eclipse
    [InlineData("आज लॉटरी का टिकट न लें।", "unsafe")]
    [InlineData("Saturn is in your twelfth house today.", "script")]
    public void Hindi_overview_checks(string overview, string? expectedCode)
    {
        var codes = OverviewIssues(Daily(), ContentLanguage.Hi, overview);

        if (expectedCode is null)
        {
            Assert.Empty(codes);
        }
        else
        {
            Assert.Contains(expectedCode, codes);
        }
    }

    [Fact]
    public void Sade_sati_is_refused_where_it_does_not_apply() =>
        Assert.Contains("fact", OverviewIssues(Daily(ZodiacSign.Taurus), ContentLanguage.En, "Your Sade Sati has begun, so keep routines steady."));

    [Fact]
    public async Task Lucky_rating_and_key_dates_must_come_from_the_facts()
    {
        var daily = await OfflineAsync(Daily(), ContentLanguage.En);
        var monthly = await OfflineAsync(Monthly(), ContentLanguage.En);
        var dailyBrief = WritingBrief.For(Daily(), ContentLanguage.En, []);
        var monthlyBrief = WritingBrief.For(Monthly(), ContentLanguage.En, []);

        var wrongLucky = QualityChecker.Check(daily with { LuckyNumber = 5, LuckyColour = "purple" }, dailyBrief, Style, 0.25);
        var wrongRating = QualityChecker.Check(daily with { Rating = 5 }, dailyBrief, Style, 0.25);
        var wrongDate = QualityChecker.Check(monthly with { KeyDates = [new KeyDate(new DateOnly(2027, 1, 20), "Plan your week with care.")] }, monthlyBrief, Style, 0.25);

        Assert.Single(dailyBrief.LuckyGrahas); // one graha per sign and day: the weekday lord, the Rashi lord or the Moon sign's lord
        Assert.Equal(1, dailyBrief.SuggestedRating);
        Assert.Equal(["lucky", "lucky"], wrongLucky.Select(i => i.Code));
        Assert.Equal("rating", Assert.Single(wrongRating).Code);
        Assert.Equal("keyDate", Assert.Single(wrongDate).Code);
    }

    [Fact]
    public async Task Offline_texts_and_lucky_values_differ_between_signs()
    {
        var signs = Enum.GetValues<ZodiacSign>();
        var texts = new List<HoroscopeContent>();
        foreach (var sign in signs)
        {
            texts.Add(await OfflineAsync(Daily(sign), ContentLanguage.En));
        }

        Assert.True(texts.Select(t => t.LuckyNumber).Distinct().Count() > 1);
        Assert.True(texts.Select(t => t.Career).Distinct().Count() > 3);
        Assert.True(texts.Select(t => t.Remedy).Distinct().Count() > 1);
    }

    [Fact]
    public async Task Section_length_is_checked()
    {
        var daily = await OfflineAsync(Daily(), ContentLanguage.En);

        var issues = QualityChecker.Check(daily with { Love = "Be kind." }, WritingBrief.For(Daily(), ContentLanguage.En, []), Style, 0.25);

        var issue = Assert.Single(issues);
        Assert.Equal(("length", "love"), (issue.Code, issue.Section));
    }

    [Theory]
    [InlineData("Recite the Hanuman Chalisa on Tuesday.", true)]
    [InlineData("recite the hanuman chalisa on tuesday", true)]
    [InlineData("Recite the Hanuman Chalisa on Tuesday or Saturday.", true)]
    [InlineData("Offer water to the rising Sun.", false)]
    [InlineData("Recite the Hanuman Chalisa in the evening with family.", true)] // same practice, other words
    [InlineData("Chant Om Namah Shivaya 11 times in the morning.", false)]
    public void A_remedy_another_rashi_has_is_rejected(string remedy, bool rejected)
    {
        var brief = WritingBrief.For(Daily(), ContentLanguage.En, [], ["Recite the Hanuman Chalisa on Tuesday.", "Feed birds in the morning."]);

        Assert.Equal(rejected, QualityChecker.RemedyClash(remedy, brief.RemediesTaken) is not null);
    }

    [Fact]
    public async Task The_brief_lists_other_signs_remedies_and_the_grahas_to_address()
    {
        var facts = Daily();
        var brief = WritingBrief.For(facts, ContentLanguage.En, [], ["Feed birds in the morning."]);

        var input = JsonDocument.Parse(brief.ToRequest(Style, []).Input).RootElement;

        Assert.Equal("Feed birds in the morning.", input.GetProperty("remediesOfOtherSigns")[0].GetString());
        var expected = new[] { Planet.Saturn, Planet.Rahu, Planet.Ketu, Planet.Mars, Planet.Sun, Planet.Jupiter, Planet.Mercury, Planet.Venus, Planet.Moon }
            .Where(g => facts.Transits.Any(t => t.Graha == g && t.Nature == TransitNature.Challenging)).Take(3);
        Assert.Equal(expected, brief.RemedyGrahas);
        Assert.Equal(brief.RemedyGrahas.Count, input.GetProperty("remedyGrahas").GetArrayLength());
        Assert.Contains("remediesOfOtherSigns", brief.ToRequest(Style, []).Instructions, StringComparison.Ordinal);
        var options = input.GetProperty("remedyOptions").EnumerateArray().Select(o => o.GetString()!).ToList();
        Assert.InRange(options.Count, 1, 4);
        Assert.Equal(OfflineTextGenerator.RemediesFor(brief.RemedyGrahas[0], ContentLanguage.En)[0], options[0]);
        Assert.All(options, o => Assert.Null(QualityChecker.RemedyClash(o, brief.RemediesTaken)));

        var good = await OfflineAsync(facts, ContentLanguage.En);
        var issues = QualityChecker.Check(good with { Remedy = "Feed birds in the morning." }, brief, Style, 0.25);
        Assert.Contains(issues, i => (i.Code, i.Section) == ("repetition", "remedy"));
    }

    [Fact]
    public async Task A_taken_remedy_is_rewritten()
    {
        var good = await OfflineAsync(Daily(), ContentLanguage.En);
        var generator = new ScriptedGenerator(Serialize(good with { Remedy = "Feed birds in the morning." }), Serialize(good with { Remedy = "Offer water to the rising Sun." }));

        var result = await Writer(generator).WriteAsync(Daily(), ContentLanguage.En, [], _ct, ["Feed birds in the morning."]);

        Assert.True(result.Passed);
        Assert.Equal(2, result.Attempts);
        Assert.Contains("Another Rashi already has this remedy", generator.Requests[1].Input, StringComparison.Ordinal);
    }

    [Fact]
    public void Overlap_counts_shared_word_triples()
    {
        Assert.Equal(1, QualityChecker.Overlap("one two three four", "zero one two three four five"));
        Assert.Equal(0, QualityChecker.Overlap("one two three", "three two one"));
        Assert.Equal(0.5, QualityChecker.Overlap("a b c d", "a b c"));
    }

    [Fact]
    public void Code_fenced_json_is_accepted_and_unknown_fields_are_not()
    {
        Assert.NotNull(QualityChecker.Parse("```json\n{\"overview\":\"x\"}\n```").Content);
        Assert.Equal("schema", QualityChecker.Parse("{\"overview\":\"x\",\"mood\":\"y\"}").Issue?.Code);
    }

    // ---------- HTTP adapter contract ----------

    [Fact]
    public async Task Chat_completions_adapter_sends_the_configured_request()
    {
        var handler = new StubHttp(HttpStatusCode.OK, """{"choices":[{"message":{"role":"assistant","content":"{\"overview\":\"x\"}"},"finish_reason":"stop"}]}""");
        var generator = Adapter(handler, new ContentGenerationOptions { Provider = "chat-completions", Model = "m-1", ApiKey = "k", ResponseFormat = "json_schema" });

        var result = await generator.GenerateAsync(new TextGenerationRequest("rules", "input", "rashiphal_daily", """{"type":"object"}"""), _ct);

        Assert.Equal("{\"overview\":\"x\"}", result.Text);
        Assert.Null(result.Usage);
        Assert.Equal("/v1/chat/completions", handler.Request!.RequestUri!.AbsolutePath);
        Assert.Equal("Bearer k", handler.Request.Headers.GetValues("Authorization").Single());
        using var body = JsonDocument.Parse(handler.Body!);
        Assert.Equal("m-1", body.RootElement.GetProperty("model").GetString());
        Assert.Equal("system", body.RootElement.GetProperty("messages")[0].GetProperty("role").GetString());
        Assert.Equal("input", body.RootElement.GetProperty("messages")[1].GetProperty("content").GetString());
        Assert.Equal("rashiphal_daily", body.RootElement.GetProperty("response_format").GetProperty("json_schema").GetProperty("name").GetString());
        Assert.Equal(3000, body.RootElement.GetProperty("max_tokens").GetInt32());
        Assert.False(body.RootElement.TryGetProperty("reasoning_effort", out _));
        Assert.True(generator.IsLive);
    }

    [Fact]
    public async Task Chat_completions_adapter_sends_reasoning_effort_and_reads_usage()
    {
        var handler = new StubHttp(HttpStatusCode.OK, """
            {"choices":[{"message":{"role":"assistant","content":"{\"overview\":\"x\"}"},"finish_reason":"stop"}],
             "usage":{"prompt_tokens":1200,"completion_tokens":640,"total_tokens":1840,"completion_tokens_details":{"reasoning_tokens":90}}}
            """);
        var generator = Adapter(handler, new ContentGenerationOptions
        {
            Provider = "chat-completions", Model = "gemini-3.5-flash-lite", ApiKey = "k", ReasoningEffort = "minimal",
            MaxTokensField = "max_completion_tokens", MaxOutputTokens = 8000,
        });

        var result = await generator.GenerateAsync(new TextGenerationRequest("r", "i", "s", "{}"), _ct);

        Assert.Equal(new TokenUsage(1200, 640, 90), result.Usage);
        using var body = JsonDocument.Parse(handler.Body!);
        Assert.Equal("minimal", body.RootElement.GetProperty("reasoning_effort").GetString());
        Assert.Equal(8000, body.RootElement.GetProperty("max_completion_tokens").GetInt32());
        Assert.False(body.RootElement.TryGetProperty("max_tokens", out _));
    }

    [Theory]
    [InlineData(HttpStatusCode.InternalServerError, "{}")]
    [InlineData(HttpStatusCode.OK, """{"choices":[{"message":{"content":"{"},"finish_reason":"length"}]}""")]
    [InlineData(HttpStatusCode.OK, """{"unexpected":true}""")]
    public async Task Chat_completions_adapter_failures_are_text_generation_exceptions(HttpStatusCode status, string response)
    {
        var generator = Adapter(new StubHttp(status, response), new ContentGenerationOptions { Provider = "chat-completions", Model = "m", ApiKey = "k" });

        await Assert.ThrowsAsync<TextGenerationException>(() => generator.GenerateAsync(new TextGenerationRequest("r", "i", "s", "{}"), _ct));
    }

    private static ChatCompletionsTextGenerator Adapter(StubHttp handler, ContentGenerationOptions options)
    {
        var http = new HttpClient(handler) { BaseAddress = new Uri("https://text.example.test/v1/") };
        http.DefaultRequestHeaders.TryAddWithoutValidation(options.AuthHeader, $"{options.AuthScheme} {options.ApiKey}");
        return new ChatCompletionsTextGenerator(http, Options.Create(options));
    }

    private static List<string> OverviewIssues(HoroscopeFactSheet facts, ContentLanguage language, string overview)
    {
        var brief = WritingBrief.For(facts, language, []);
        var content = OfflineAsync(facts, language).GetAwaiter().GetResult();
        var issues = QualityChecker.Check(content with { Overview = overview + " " + Filler(language) }, brief, Style, 0.25);
        return issues.Where(i => i.Section == "overview" && i.Code != "length").Select(i => i.Code).ToList();
    }

    private static string Filler(ContentLanguage language) => language == ContentLanguage.Hi
        ? "दिन को सरल रखें और एक समय पर एक ही काम करें। अपनों से प्रेम से बात करें और समय पर आराम करें।"
        : "Keep the day simple and finish one task at a time. Speak kindly with family and rest on time tonight.";

    private static string Serialize(HoroscopeContent content) => JsonSerializer.Serialize(content);

    /// <summary>Returns the queued answers in order; null throws like a provider outage.</summary>
    private sealed class ScriptedGenerator(params string?[] answers) : ITextGenerator
    {
        private int _next;

        public List<TextGenerationRequest> Requests { get; } = [];

        public string Name => "scripted";

        public bool IsLive => true;

        public Task<TextGenerationResult> GenerateAsync(TextGenerationRequest request, CancellationToken cancellationToken)
        {
            Requests.Add(request);
            var answer = answers[Math.Min(_next++, answers.Length - 1)];
            return answer is null ? throw new TextGenerationException("down") : Task.FromResult(new TextGenerationResult(answer, new TokenUsage(100, 50)));
        }
    }

    private sealed class StubHttp(HttpStatusCode status, string response) : HttpMessageHandler
    {
        public HttpRequestMessage? Request { get; private set; }

        public string? Body { get; private set; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Request = request;
            Body = await request.Content!.ReadAsStringAsync(cancellationToken);
            return new HttpResponseMessage(status) { Content = new StringContent(response, Encoding.UTF8, "application/json") };
        }
    }
}
