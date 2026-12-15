using System.Text.Json;
using System.Text.Json.Nodes;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Horoscopes;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Domain.Common;

namespace JyotishKalash.Api.OpenApi;

/// <summary>Swagger examples for the astrology endpoints, built from the real DTOs (shortened lists).</summary>
internal static class AstrologyExamples
{
    private static readonly TimeSpan Ist = TimeSpan.FromMinutes(330);
    private static readonly Guid Id = Guid.Parse("0193a8f2-5c1e-7b3a-9d4e-2f6a8b1c3d5e");
    private static readonly DateTimeOffset Now = new(2026, 12, 2, 10, 15, 0, TimeSpan.Zero);

    private static readonly AstrologySettings Settings = new("LAHIRI", "Mean", "VimshottariJanma", "TrueSiderealSolar", GunaMilan.TablesVersion);

    private static readonly HoroscopeContent ContentEn = new()
    {
        Overview = "With the Moon in your 10th house, work takes centre stage today. Finish pending tasks before noon.",
        Love = "Speak gently at home; a small gesture is worth more than long explanations.",
        Career = "A senior notices steady effort. Keep promises small and deliver them on time.",
        Money = "Avoid lending money today. Small savings made now help next week.",
        Health = "Drink enough water and take a short walk after lunch.",
        LuckyNumber = 1,
        LuckyColour = "Orange",
        Rating = 4,
        Remedy = "Offer water to the Sun at sunrise.",
    };

    private static readonly HoroscopeContent ContentHi = new()
    {
        Overview = "चंद्रमा आपके दसवें भाव में है, आज काम पर ध्यान रहेगा। दोपहर से पहले रुके काम पूरे करें।",
        Love = "घर में नम्रता से बात करें; छोटा-सा स्नेह लंबी बातों से अधिक असर करेगा।",
        Career = "वरिष्ठ आपकी लगन देखेंगे। छोटे वादे करें और समय पर पूरे करें।",
        Money = "आज उधार देने से बचें। अभी की छोटी बचत अगले सप्ताह काम आएगी।",
        Health = "पर्याप्त पानी पिएँ और दोपहर के भोजन के बाद थोड़ा टहलें।",
        LuckyNumber = 1,
        LuckyColour = "नारंगी",
        Rating = 4,
        Remedy = "सूर्योदय के समय सूर्य को जल अर्पित करें।",
    };

    private static readonly AdminHoroscopeReviewItem ReviewItem = new(HoroscopePeriod.Yearly, new DateOnly(2027, 1, 1), ZodiacSign.Leo,
        new DateTimeOffset(2026, 12, 1, 0, 30, 0, TimeSpan.Zero), []);

    private static readonly BirthDetailsRequest Details =
        new("Priya Sharma", Gender.Female, new DateOnly(1994, 8, 17), new TimeOnly(14, 35), false, "Kanpur, Kanpur Nagar, Uttar Pradesh", 26.46523, 80.34975, "Asia/Kolkata");

    private static readonly BirthInput Birth = Details.ToInput();

    private static readonly ManglikInfo Manglik = ManglikInfo.From(ZodiacSign.Sagittarius, ZodiacSign.Taurus, ZodiacSign.Gemini, 32.5);

    private static ChartResult Chart()
    {
        var planets = new List<PlanetPosition>
        {
            new(Planet.Sun, ZodiacSign.Cancer, 1.2, 91.2, 8, Nakshatra.Punarvasu, 4, Planet.Jupiter, false, false, Dignity.Friend),
            new(Planet.Moon, ZodiacSign.Taurus, 14.8, 44.8, 6, Nakshatra.Rohini, 2, Planet.Moon, false, false, Dignity.Exalted),
        };
        var antar = new DashaPeriod(Planet.Moon, 2, new DateTimeOffset(1994, 8, 17, 14, 35, 0, Ist), new DateTimeOffset(1995, 3, 2, 9, 12, 0, Ist), []);
        return new ChartResult(
            new LagnaInfo(ZodiacSign.Sagittarius, 7.4, 247.4, Nakshatra.Mula, 3),
            ZodiacSign.Taurus, Nakshatra.Rohini, 2, false, planets,
            [new HouseInfo(1, ZodiacSign.Sagittarius, Planet.Jupiter, []), new HouseInfo(6, ZodiacSign.Taurus, Planet.Venus, [Planet.Moon])],
            [new VargaChart(Varga.D9, ZodiacSign.Gemini, [new VargaPlacement(Planet.Sun, ZodiacSign.Pisces), new VargaPlacement(Planet.Moon, ZodiacSign.Aquarius)])],
            [new DashaPeriod(Planet.Moon, 1, antar.Start, new DateTimeOffset(2001, 1, 9, 3, 40, 0, Ist), [antar])],
            Manglik);
    }

    private static MatchResult Match() => GunaMilan.Calculate(
        new MatchPerson("Rahul Verma", ZodiacSign.Aquarius, 10.2, Nakshatra.Shatabhisha, 1, ManglikInfo.From(ZodiacSign.Leo, ZodiacSign.Aquarius, ZodiacSign.Aries, 12)),
        new MatchPerson("Priya Sharma", ZodiacSign.Taurus, 14.8, Nakshatra.Rohini, 2, Manglik));

    private static PanchangResult Panchang()
    {
        var day = new DateTimeOffset(2026, 12, 2, 0, 0, 0, Ist);
        TimeWindow W(double from, double to) => new(day.AddHours(from), day.AddHours(to));
        return new PanchangResult(new DateOnly(2026, 12, 2), 26.46523, 80.34975, "Asia/Kolkata",
            day.AddHours(6).AddMinutes(45), day.AddHours(17).AddMinutes(8), DayOfWeek.Wednesday,
            new TithiInfo(24, Paksha.Krishna, day.AddHours(18).AddMinutes(40)), Paksha.Krishna,
            new PanchangNakshatra(Nakshatra.UttaraPhalguni, 1, day.AddDays(1).AddHours(9).AddMinutes(25)),
            Yoga.Vishkambha, Karana.Taitila, LunarMonth.Kartika, false,
            W(11.9, 13.2), W(8.05, 9.35), W(10.6, 11.9), W(11.55, 12.25),
            day.AddDays(1).AddHours(6).AddMinutes(46),
            PanchangMath.Choghadiya(day.AddHours(6).AddMinutes(45), day.AddHours(17).AddMinutes(8), day.AddDays(1).AddHours(6).AddMinutes(46), DayOfWeek.Wednesday));
    }

    private static readonly Dictionary<Type, Func<object>> Examples = new()
    {
        [typeof(BirthDetailsRequest)] = () => Details,
        [typeof(KundliResponse)] = () => new KundliResponse(Id, Birth.Name, Birth, Chart(), "VedAstro", Settings, Now, false),
        [typeof(MatchRequest)] = () => new MatchRequest(new MatchPartyRequest(Id, null), new MatchPartyRequest(null, Details)),
        [typeof(MatchReportDto)] = () => new MatchReportDto(Id, Birth with { Name = "Rahul Verma", Gender = Gender.Male }, Birth, Match(), "VedAstro", Settings, Now),
        [typeof(MatchListItem)] = () => new MatchListItem(Id, "Rahul Verma", "Priya Sharma", Match().Total, Match().Verdict, Now),
        [typeof(PagedResult<MatchListItem>)] = () =>
            new PagedResult<MatchListItem>([new MatchListItem(Id, "Rahul Verma", "Priya Sharma", Match().Total, Match().Verdict, Now)], 1, 20, 1),
        [typeof(PanchangResponse)] = () => new PanchangResponse(Panchang(), "VedAstro", Settings),
        [typeof(HoroscopeDto)] = () => new HoroscopeDto(new DateOnly(2026, 12, 2), ZodiacSign.Leo, true,
            "A good day to finish pending work. Speak gently at home.", "रुके हुए काम पूरे करने का अच्छा दिन। घर में नम्रता से बात करें।", Now,
            ContentEn, ContentHi),
        [typeof(HoroscopeContent)] = () => ContentEn,
        [typeof(SaveHoroscopeContentRequest)] = () => new SaveHoroscopeContentRequest(ContentEn, ContentHi, true),
        [typeof(AdminHoroscopeReviewItem)] = () => ReviewItem,
        [typeof(PagedResult<AdminHoroscopeReviewItem>)] = () => new PagedResult<AdminHoroscopeReviewItem>([ReviewItem], 1, 20, 1),
        [typeof(SaveHoroscopeRequest)] = () => new SaveHoroscopeRequest(
            "A good day to finish pending work. Speak gently at home.", "रुके हुए काम पूरे करने का अच्छा दिन। घर में नम्रता से बात करें।"),
        [typeof(AdminHoroscopeDto)] = () => new AdminHoroscopeDto(ZodiacSign.Leo,
            "A good day to finish pending work.", "रुके हुए काम पूरे करने का अच्छा दिन।", HoroscopeStatus.NeedsReview, null, Now,
            HoroscopeSource.Generated, ContentEn, ContentHi, ["en length/love: 38 words, expected 40–70"], "chat-completions:gemini-3.5-flash-lite", false),
        [typeof(IReadOnlyList<AdminHoroscopeVersionDto>)] = () => new List<AdminHoroscopeVersionDto>
        {
            new(2, HoroscopeVersionAction.Edited, Now, Id, HoroscopeSource.Manual, HoroscopeStatus.Draft, null,
                "A good day to finish pending work.", "रुके हुए काम पूरे करने का अच्छा दिन।", ContentEn, ContentHi, null, false),
            new(1, HoroscopeVersionAction.Generated, Now.AddHours(-20), null, HoroscopeSource.Generated, HoroscopeStatus.NeedsReview, null,
                "A good day to finish old work.", "पुराने काम पूरे करने का अच्छा दिन।", ContentEn, ContentHi, "chat-completions:gemini-3.5-flash-lite", false),
        },
        [typeof(AdminHoroscopeDay)] = () => new AdminHoroscopeDay(new DateOnly(2026, 12, 2),
            [new AdminHoroscopeDto(ZodiacSign.Aries, "Travel brings good news.", "यात्रा से शुभ समाचार मिलेगा।", HoroscopeStatus.Published, Now, Now)]),
        [typeof(AdminHoroscopeDaySummary)] = () => new AdminHoroscopeDaySummary(new DateOnly(2026, 12, 2), 12, 11, Now, 1),
        [typeof(TransitTableResponse)] = () => new TransitTableResponse(
            new TransitTable(
                Planet.Saturn,
                new DateTimeOffset(1900, 1, 1, 0, 0, 0, TimeSpan.Zero),
                new DateTimeOffset(2201, 1, 1, 0, 0, 0, TimeSpan.Zero),
                ZodiacSign.Sagittarius,
                false,
                [
                    new SignIngress(new DateTimeOffset(2025, 3, 29, 16, 17, 0, TimeSpan.Zero), ZodiacSign.Pisces, false),
                    new SignIngress(new DateTimeOffset(2027, 6, 2, 23, 57, 0, TimeSpan.Zero), ZodiacSign.Aries, false),
                    new SignIngress(new DateTimeOffset(2027, 10, 20, 1, 42, 0, TimeSpan.Zero), ZodiacSign.Pisces, true),
                ],
                [
                    new PlanetStation(new DateTimeOffset(2026, 7, 26, 19, 56, 0, TimeSpan.Zero), true),
                    new PlanetStation(new DateTimeOffset(2026, 12, 10, 23, 30, 0, TimeSpan.Zero), false),
                ]),
            "VedAstro", "LAHIRI", Now),
        [typeof(PublishHoroscopeDayRequest)] = () => new PublishHoroscopeDayRequest(new DateTimeOffset(2026, 12, 3, 0, 30, 0, TimeSpan.Zero)),
    };

    public static bool TryGet(Type type, out JsonNode? example)
    {
        example = Examples.TryGetValue(type, out var make)
            ? JsonSerializer.SerializeToNode(make(), type, AstroJson.Options)
            : null;
        return example is not null;
    }
}
