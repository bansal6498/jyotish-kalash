using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.Application.Astrology;

/// <summary>
/// Ashtakoota (Guna Milan, 36 points) from the boy's and girl's Moon sign and nakshatra.
/// Standard North Indian tables. Nadi and Bhakoot dosha are detected; approved cancellation exceptions are listed
/// separately and never restore points (astrologer's decision, 2026-12-02). Every table is in this file so the astrologer can review it; bump <see cref="TablesVersion"/> on any change.
/// </summary>
public static class GunaMilan
{
    public const string TablesVersion = "ashtakoota-v2";

    public const int MaxTotal = 36;

    // ----- Varna (1): by Moon sign. Higher number = higher varna. -----
    private static readonly string[] VarnaNames = ["shudra", "vaishya", "kshatriya", "brahmin"];

    // Fire = Kshatriya, Earth = Vaishya, Air = Shudra, Water = Brahmin.
    private static readonly int[] SignVarna = [2, 1, 0, 3, 2, 1, 0, 3, 2, 1, 0, 3];

    // ----- Vashya (2) -----
    private enum VashyaGroup
    {
        Chatushpada,
        Manava,
        Jalachara,
        Vanachara,
        Keeta,
    }

    // Rows: boy, columns: girl; order as VashyaGroup.
    private static readonly double[,] VashyaPoints =
    {
        { 2, 1, 1, 0.5, 1 },
        { 1, 2, 0.5, 0, 1 },
        { 1, 0.5, 2, 1, 1 },
        { 0.5, 0, 1, 2, 0 },
        { 1, 1, 1, 0, 2 },
    };

    // ----- Yoni (4) -----
    private static readonly string[] YoniNames =
        ["horse", "elephant", "sheep", "serpent", "dog", "cat", "rat", "cow", "buffalo", "tiger", "deer", "monkey", "mongoose", "lion"];

    // Animal of each nakshatra, Ashwini..Revati, as an index into YoniNames.
    private static readonly int[] NakshatraYoni =
    [
        0, 1, 2, 3, 3, 4, 5, 2, 5, 6, 6, 7, 8, 9, 8, 9, 10, 10, 4, 11, 12, 11, 13, 0, 13, 7, 1,
    ];

    // Symmetric; same animal 4, sworn enemies 0.
    private static readonly int[,] YoniPoints =
    {
        //      Hor Ele She Ser Dog Cat Rat Cow Buf Tig Dee Mon Mgo Lio
        /*Hor*/ { 4, 2, 2, 3, 2, 2, 2, 1, 0, 1, 3, 3, 2, 1 },
        /*Ele*/ { 2, 4, 3, 3, 2, 2, 2, 2, 3, 1, 2, 3, 2, 0 },
        /*She*/ { 2, 3, 4, 2, 1, 2, 1, 3, 3, 1, 2, 0, 3, 1 },
        /*Ser*/ { 3, 3, 2, 4, 2, 1, 1, 1, 1, 2, 2, 2, 0, 2 },
        /*Dog*/ { 2, 2, 1, 2, 4, 2, 1, 2, 2, 1, 0, 2, 1, 1 },
        /*Cat*/ { 2, 2, 2, 1, 2, 4, 0, 2, 2, 1, 3, 3, 2, 1 },
        /*Rat*/ { 2, 2, 1, 1, 1, 0, 4, 2, 2, 2, 2, 2, 1, 2 },
        /*Cow*/ { 1, 2, 3, 1, 2, 2, 2, 4, 3, 0, 3, 2, 2, 1 },
        /*Buf*/ { 0, 3, 3, 1, 2, 2, 2, 3, 4, 1, 2, 2, 2, 1 },
        /*Tig*/ { 1, 1, 1, 2, 1, 1, 2, 0, 1, 4, 1, 1, 2, 1 },
        /*Dee*/ { 3, 2, 2, 2, 0, 3, 2, 3, 2, 1, 4, 2, 2, 1 },
        /*Mon*/ { 3, 3, 0, 2, 2, 3, 2, 2, 2, 1, 2, 4, 3, 2 },
        /*Mgo*/ { 2, 2, 3, 0, 1, 2, 1, 2, 2, 2, 2, 3, 4, 2 },
        /*Lio*/ { 1, 0, 1, 2, 1, 1, 2, 1, 1, 1, 1, 2, 2, 4 },
    };

    // ----- Graha Maitri (5): natural relationships of sign lords. 2 friend, 1 neutral, 0 enemy. -----
    // Rows/columns: Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn (Planet enum order).
    private static readonly int[,] NaturalRelation =
    {
        /*Sun*/     { 2, 2, 2, 1, 2, 0, 0 },
        /*Moon*/    { 2, 2, 1, 2, 1, 1, 1 },
        /*Mars*/    { 2, 2, 2, 0, 2, 1, 1 },
        /*Mercury*/ { 2, 0, 1, 2, 1, 2, 1 },
        /*Jupiter*/ { 2, 2, 2, 0, 2, 0, 1 },
        /*Venus*/   { 0, 0, 1, 2, 1, 2, 2 },
        /*Saturn*/  { 0, 0, 0, 2, 1, 2, 2 },
    };

    // ----- Gana (6) -----
    private static readonly string[] GanaNames = ["deva", "manushya", "rakshasa"];

    private static readonly int[] NakshatraGana =
    [
        0, 1, 2, 1, 0, 1, 0, 0, 2, 2, 1, 1, 0, 2, 0, 2, 0, 2, 2, 1, 1, 0, 2, 2, 1, 1, 0,
    ];

    // Rows: boy, columns: girl; order deva, manushya, rakshasa.
    private static readonly int[,] GanaPoints =
    {
        { 6, 6, 1 },
        { 5, 6, 0 },
        { 1, 0, 6 },
    };

    // ----- Nadi (8) -----
    private static readonly string[] NadiNames = ["adi", "madhya", "antya"];

    // Repeats Adi, Madhya, Antya, Antya, Madhya, Adi from Ashwini.
    private static readonly int[] NadiCycle = [0, 1, 2, 2, 1, 0];

    public static MatchResult Calculate(MatchPerson boy, MatchPerson girl)
    {
        ArgumentNullException.ThrowIfNull(boy);
        ArgumentNullException.ThrowIfNull(girl);

        var kootas = new List<KootaScore>
        {
            Varna(boy, girl),
            Vashya(boy, girl),
            Tara(boy, girl),
            Yoni(boy, girl),
            GrahaMaitri(boy, girl),
            Gana(boy, girl),
            Bhakoot(boy, girl),
            Nadi(boy, girl),
        };

        var total = kootas.Sum(k => k.Obtained);
        var nadiDosha = kootas[(int)Koota.Nadi].Obtained == 0;
        var bhakootDosha = kootas[(int)Koota.Bhakoot].Obtained == 0;
        return new MatchResult(
            boy,
            girl,
            kootas,
            total,
            MaxTotal,
            NadiDosha: nadiDosha,
            BhakootDosha: bhakootDosha,
            ManglikMismatch: boy.Manglik.IsManglik != girl.Manglik.IsManglik,
            Verdict: VerdictFor(total),
            Cancellations: Cancellations(boy, girl, nadiDosha, bhakootDosha));
    }

    /// <summary>Approved exceptions (2026-12-02). At most one rule per dosha; the first that applies is reported.</summary>
    internal static IReadOnlyList<DoshaCancellation> Cancellations(MatchPerson boy, MatchPerson girl, bool nadiDosha, bool bhakootDosha)
    {
        var list = new List<DoshaCancellation>();
        if (nadiDosha)
        {
            var sameSign = boy.MoonSign == girl.MoonSign;
            var sameNakshatra = boy.Nakshatra == girl.Nakshatra;
            DoshaCancellationRule? rule = (sameSign, sameNakshatra) switch
            {
                (true, false) => DoshaCancellationRule.NadiSameSignDifferentNakshatra,
                (false, true) => DoshaCancellationRule.NadiSameNakshatraDifferentSign,
                (true, true) when boy.Pada != girl.Pada => DoshaCancellationRule.NadiSameNakshatraDifferentPada,
                _ => null,
            };
            if (rule is { } r)
            {
                list.Add(new DoshaCancellation(Koota.Nadi, r));
            }
        }

        if (bhakootDosha)
        {
            var b = Zodiac.LordOf(boy.MoonSign);
            var g = Zodiac.LordOf(girl.MoonSign);
            if (b == g)
            {
                list.Add(new DoshaCancellation(Koota.Bhakoot, DoshaCancellationRule.BhakootSameLord));
            }
            else if (NaturalRelation[(int)b, (int)g] == 2 && NaturalRelation[(int)g, (int)b] == 2)
            {
                list.Add(new DoshaCancellation(Koota.Bhakoot, DoshaCancellationRule.BhakootFriendlyLords));
            }
        }

        return list;
    }

    public static MatchVerdict VerdictFor(double total) => total switch
    {
        < 18 => MatchVerdict.NotRecommended,
        < 25 => MatchVerdict.Average,
        < 33 => MatchVerdict.Good,
        _ => MatchVerdict.Excellent,
    };

    internal static KootaScore Varna(MatchPerson boy, MatchPerson girl)
    {
        var b = SignVarna[(int)boy.MoonSign];
        var g = SignVarna[(int)girl.MoonSign];
        return new KootaScore(Koota.Varna, b >= g ? 1 : 0, 1, VarnaNames[b], VarnaNames[g]);
    }

    internal static KootaScore Vashya(MatchPerson boy, MatchPerson girl)
    {
        var b = VashyaOf(boy);
        var g = VashyaOf(girl);
        return new KootaScore(Koota.Vashya, VashyaPoints[(int)b, (int)g], 2, Key(b), Key(g));
    }

    /// <summary>Counted both ways; a count whose remainder (mod 9) is 3, 5 or 7 is inauspicious. 1.5 points per good direction.</summary>
    internal static KootaScore Tara(MatchPerson boy, MatchPerson girl)
    {
        var fromGirl = Count27((int)girl.Nakshatra, (int)boy.Nakshatra) % 9;
        var fromBoy = Count27((int)boy.Nakshatra, (int)girl.Nakshatra) % 9;
        var points = (IsGoodTara(fromGirl) ? 1.5 : 0) + (IsGoodTara(fromBoy) ? 1.5 : 0);
        // Boy's value: the tara of his nakshatra counted from hers; girl's value the other way.
        return new KootaScore(Koota.Tara, points, 3, TaraName(fromGirl), TaraName(fromBoy));
    }

    internal static KootaScore Yoni(MatchPerson boy, MatchPerson girl)
    {
        var b = NakshatraYoni[(int)boy.Nakshatra];
        var g = NakshatraYoni[(int)girl.Nakshatra];
        return new KootaScore(Koota.Yoni, YoniPoints[b, g], 4, YoniNames[b], YoniNames[g]);
    }

    internal static KootaScore GrahaMaitri(MatchPerson boy, MatchPerson girl)
    {
        var b = Zodiac.LordOf(boy.MoonSign);
        var g = Zodiac.LordOf(girl.MoonSign);
        double points;
        if (b == g)
        {
            points = 5;
        }
        else
        {
            var bToG = NaturalRelation[(int)b, (int)g];
            var gToB = NaturalRelation[(int)g, (int)b];
            points = (Math.Min(bToG, gToB), Math.Max(bToG, gToB)) switch
            {
                (2, 2) => 5,
                (1, 2) => 4,
                (1, 1) => 3,
                (0, 2) => 1,
                (0, 1) => 0.5,
                _ => 0,
            };
        }

        return new KootaScore(Koota.GrahaMaitri, points, 5, Key(b), Key(g));
    }

    internal static KootaScore Gana(MatchPerson boy, MatchPerson girl)
    {
        var b = NakshatraGana[(int)boy.Nakshatra];
        var g = NakshatraGana[(int)girl.Nakshatra];
        return new KootaScore(Koota.Gana, GanaPoints[b, g], 6, GanaNames[b], GanaNames[g]);
    }

    /// <summary>Moon signs 2/12, 5/9 or 6/8 from each other score 0; all other positions 7.</summary>
    internal static KootaScore Bhakoot(MatchPerson boy, MatchPerson girl)
    {
        var count = Zodiac.HouseFrom(girl.MoonSign, boy.MoonSign);
        var bad = count is 2 or 12 or 5 or 9 or 6 or 8;
        return new KootaScore(Koota.Bhakoot, bad ? 0 : 7, 7, Key(boy.MoonSign), Key(girl.MoonSign));
    }

    internal static KootaScore Nadi(MatchPerson boy, MatchPerson girl)
    {
        var b = NadiOf(boy.Nakshatra);
        var g = NadiOf(girl.Nakshatra);
        return new KootaScore(Koota.Nadi, b == g ? 0 : 8, 8, NadiNames[b], NadiNames[g]);
    }

    private static int NadiOf(Nakshatra nakshatra) => NadiCycle[(int)nakshatra % 6];

    private static VashyaGroup VashyaOf(MatchPerson person) => person.MoonSign switch
    {
        ZodiacSign.Aries or ZodiacSign.Taurus => VashyaGroup.Chatushpada,
        ZodiacSign.Gemini or ZodiacSign.Virgo or ZodiacSign.Libra or ZodiacSign.Aquarius => VashyaGroup.Manava,
        ZodiacSign.Cancer or ZodiacSign.Pisces => VashyaGroup.Jalachara,
        ZodiacSign.Leo => VashyaGroup.Vanachara,
        ZodiacSign.Scorpio => VashyaGroup.Keeta,

        // First half of Sagittarius is human, second half four-footed; Capricorn the other way, then aquatic.
        ZodiacSign.Sagittarius => person.MoonDegreeInSign < 15 ? VashyaGroup.Manava : VashyaGroup.Chatushpada,
        ZodiacSign.Capricorn => person.MoonDegreeInSign < 15 ? VashyaGroup.Chatushpada : VashyaGroup.Jalachara,
        _ => throw new ArgumentOutOfRangeException(nameof(person)),
    };

    /// <summary>Inclusive count from one nakshatra to another (1–27).</summary>
    private static int Count27(int from, int to) => ((to - from + 27) % 27) + 1;

    private static bool IsGoodTara(int remainder) => remainder is not (3 or 5 or 7);

    private static readonly string[] TaraNames =
        ["paramaMitra", "janma", "sampat", "vipat", "kshema", "pratyari", "sadhana", "naidhana", "mitra"];

    /// <summary>Tara name for a count remainder (0 = 9th, Parama Mitra).</summary>
    private static string TaraName(int remainder) => TaraNames[remainder];

    private static string Key<T>(T value)
        where T : struct, Enum
    {
        var name = value.ToString();
        return char.ToLowerInvariant(name[0]) + name[1..];
    }
}
