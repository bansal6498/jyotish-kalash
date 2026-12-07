using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.UnitTests.Astrology;

public sealed class GunaMilanTests
{
    private static readonly ManglikInfo NotManglik = new(false, false, 3, 3, null);

    private static MatchPerson Person(ZodiacSign sign, Nakshatra nakshatra, double degree = 10, ManglikInfo? manglik = null) =>
        new("p", sign, degree, nakshatra, 1, manglik ?? NotManglik);

    [Fact]
    public void Maxima_are_1_to_8_and_total_36()
    {
        var result = GunaMilan.Calculate(Person(ZodiacSign.Aries, Nakshatra.Ashwini), Person(ZodiacSign.Leo, Nakshatra.Magha));

        Assert.Equal(Enum.GetValues<Koota>(), result.Kootas.Select(k => k.Koota));
        Assert.Equal([1, 2, 3, 4, 5, 6, 7, 8], result.Kootas.Select(k => k.Max));
        Assert.Equal(36, result.Max);
        Assert.Equal(result.Kootas.Sum(k => k.Obtained), result.Total);
    }

    [Fact]
    public void Every_pair_scores_within_maxima()
    {
        foreach (var boy in Enum.GetValues<Nakshatra>())
        {
            foreach (var girl in Enum.GetValues<Nakshatra>())
            {
                var boyPerson = Person(SignOf(boy), boy);
                var girlPerson = Person(SignOf(girl), girl);
                var result = GunaMilan.Calculate(boyPerson, girlPerson);
                Assert.All(result.Kootas, k => Assert.InRange(k.Obtained, 0, k.Max));
                Assert.InRange(result.Total, 0, 36);
            }
        }
    }

    [Fact]
    public void Same_nakshatra_and_sign()
    {
        // Rohini–Rohini: same nadi (0), same sign (Bhakoot 7), same yoni, gana, lord, varna, vashya.
        var result = GunaMilan.Calculate(Person(ZodiacSign.Taurus, Nakshatra.Rohini), Person(ZodiacSign.Taurus, Nakshatra.Rohini));
        var k = result.Kootas.ToDictionary(x => x.Koota, x => x.Obtained);

        Assert.Equal(1, k[Koota.Varna]);
        Assert.Equal(2, k[Koota.Vashya]);
        Assert.Equal(3, k[Koota.Tara]); // count 1 each way = Janma, not 3/5/7
        Assert.Equal(4, k[Koota.Yoni]);
        Assert.Equal(5, k[Koota.GrahaMaitri]);
        Assert.Equal(6, k[Koota.Gana]);
        Assert.Equal(7, k[Koota.Bhakoot]);
        Assert.Equal(0, k[Koota.Nadi]);
        Assert.True(result.NadiDosha);
        Assert.False(result.BhakootDosha);
        Assert.Equal(28, result.Total);
        Assert.Equal(MatchVerdict.Good, result.Verdict);
    }

    [Fact]
    public void Vedastro_sample_pair()
    {
        // VedAstro MatchReport fixture: boy Aquarius/Shatabhisha-1, girl Taurus/Rohini-2.
        var result = GunaMilan.Calculate(Person(ZodiacSign.Aquarius, Nakshatra.Shatabhisha), Person(ZodiacSign.Taurus, Nakshatra.Rohini));
        var k = result.Kootas.ToDictionary(x => x.Koota);

        Assert.Equal(("shudra", "vaishya", 0d), (k[Koota.Varna].BoyValue, k[Koota.Varna].GirlValue, k[Koota.Varna].Obtained));
        Assert.Equal(("manava", "chatushpada", 1d), (k[Koota.Vashya].BoyValue, k[Koota.Vashya].GirlValue, k[Koota.Vashya].Obtained));
        Assert.Equal(("horse", "serpent"), (k[Koota.Yoni].BoyValue, k[Koota.Yoni].GirlValue));
        Assert.Equal(5, k[Koota.GrahaMaitri].Obtained); // Saturn–Venus, mutual friends (VedAstro also gives 5)
        Assert.Equal(("rakshasa", "manushya", 0d), (k[Koota.Gana].BoyValue, k[Koota.Gana].GirlValue, k[Koota.Gana].Obtained));
        Assert.Equal(7, k[Koota.Bhakoot].Obtained); // Taurus→Aquarius is 10th (4/10)
        Assert.Equal(("adi", "antya", 8d), (k[Koota.Nadi].BoyValue, k[Koota.Nadi].GirlValue, k[Koota.Nadi].Obtained));
    }

    [Theory]
    [InlineData(ZodiacSign.Aries, ZodiacSign.Taurus, 0)]   // 2/12
    [InlineData(ZodiacSign.Aries, ZodiacSign.Leo, 0)]      // 5/9
    [InlineData(ZodiacSign.Aries, ZodiacSign.Virgo, 0)]    // 6/8
    [InlineData(ZodiacSign.Aries, ZodiacSign.Libra, 7)]    // 1/7
    [InlineData(ZodiacSign.Aries, ZodiacSign.Gemini, 7)]   // 3/11
    [InlineData(ZodiacSign.Aries, ZodiacSign.Cancer, 7)]   // 4/10
    public void Bhakoot(ZodiacSign boy, ZodiacSign girl, double expected)
    {
        var result = GunaMilan.Calculate(Person(boy, Nakshatra.Ashwini), Person(girl, Nakshatra.Bharani));
        Assert.Equal(expected, result.Kootas[(int)Koota.Bhakoot].Obtained);
        Assert.Equal(expected == 0, result.BhakootDosha);
    }

    [Theory]
    [InlineData(Nakshatra.Ashwini, Nakshatra.Shatabhisha, 0)] // both Adi
    [InlineData(Nakshatra.Bharani, Nakshatra.Pushya, 0)]      // both Madhya
    [InlineData(Nakshatra.Krittika, Nakshatra.Revati, 0)]     // both Antya
    [InlineData(Nakshatra.Ashwini, Nakshatra.Bharani, 8)]
    public void Nadi(Nakshatra boy, Nakshatra girl, double expected)
    {
        var result = GunaMilan.Calculate(Person(SignOf(boy), boy), Person(SignOf(girl), girl));
        Assert.Equal(expected, result.Kootas[(int)Koota.Nadi].Obtained);
    }

    [Theory]
    [InlineData(ZodiacSign.Sagittarius, 5, "manava")]
    [InlineData(ZodiacSign.Sagittarius, 20, "chatushpada")]
    [InlineData(ZodiacSign.Capricorn, 5, "chatushpada")]
    [InlineData(ZodiacSign.Capricorn, 20, "jalachara")]
    public void Vashya_splits_sagittarius_and_capricorn(ZodiacSign sign, double degree, string group)
    {
        var result = GunaMilan.Calculate(Person(sign, Nakshatra.Mula, degree), Person(ZodiacSign.Aries, Nakshatra.Ashwini));
        Assert.Equal(group, result.Kootas[(int)Koota.Vashya].BoyValue);
    }

    [Theory]
    [InlineData(17.5, MatchVerdict.NotRecommended)]
    [InlineData(18, MatchVerdict.Average)]
    [InlineData(25, MatchVerdict.Good)]
    [InlineData(33, MatchVerdict.Excellent)]
    public void Verdict(double total, MatchVerdict expected) => Assert.Equal(expected, GunaMilan.VerdictFor(total));

    [Fact]
    public void Manglik_mismatch()
    {
        var manglik = ManglikInfo.From(ZodiacSign.Aries, ZodiacSign.Aries, ZodiacSign.Libra, null); // Mars 7th
        var result = GunaMilan.Calculate(Person(ZodiacSign.Aries, Nakshatra.Ashwini, manglik: manglik), Person(ZodiacSign.Leo, Nakshatra.Magha));
        Assert.True(manglik.IsManglik);
        Assert.True(result.ManglikMismatch);
    }

    [Fact]
    public void Mars_from_lagna_only_is_manglik()
    {
        // Lagna Aries, Moon Cancer, Mars Libra: 7th from lagna, 4th from Moon.
        var m = ManglikInfo.From(ZodiacSign.Aries, ZodiacSign.Cancer, ZodiacSign.Libra, null);
        Assert.True(m.IsManglik);
        Assert.False(m.IsAnshikMangal);
    }

    [Fact]
    public void Mars_from_moon_only_is_anshik_mangal()
    {
        // Lagna Aries, Moon Leo, Mars Leo: 5th from lagna, 1st from Moon.
        var m = ManglikInfo.From(ZodiacSign.Aries, ZodiacSign.Leo, ZodiacSign.Leo, null);
        Assert.False(m.IsManglik);
        Assert.True(m.IsAnshikMangal);
    }

    [Fact]
    public void Anshik_mangal_does_not_count_as_mismatch()
    {
        var anshik = ManglikInfo.From(ZodiacSign.Aries, ZodiacSign.Leo, ZodiacSign.Leo, null);
        var result = GunaMilan.Calculate(Person(ZodiacSign.Leo, Nakshatra.Magha, manglik: anshik), Person(ZodiacSign.Aries, Nakshatra.Ashwini));
        Assert.False(result.ManglikMismatch);
    }

    [Fact]
    public void Stored_chart_under_old_rule_reads_with_new_rule()
    {
        // Saved before 2026-12-07, when Moon-only counted as Manglik.
        const string json = """{"isManglik":true,"fromLagna":false,"fromMoon":true,"marsHouseFromLagna":5,"marsHouseFromMoon":1,"providerScore":null}""";
        var m = AstroJson.Deserialize<ManglikInfo>(json);
        Assert.False(m.IsManglik);
        Assert.True(m.IsAnshikMangal);
        Assert.Contains("\"isAnshikMangal\":true", AstroJson.Serialize(m));
    }

    private static MatchPerson At(ZodiacSign sign, Nakshatra nakshatra, int pada = 1) => new("p", sign, 10, nakshatra, pada, NotManglik);

    [Fact]
    public void Nadi_cancelled_when_same_sign_different_nakshatra()
    {
        // Ardra and Punarvasu are both Adi nadi; both can fall in Gemini.
        var result = GunaMilan.Calculate(At(ZodiacSign.Gemini, Nakshatra.Ardra), At(ZodiacSign.Gemini, Nakshatra.Punarvasu));

        Assert.True(result.NadiDosha);
        Assert.Equal([new DoshaCancellation(Koota.Nadi, DoshaCancellationRule.NadiSameSignDifferentNakshatra)], result.Cancellations);
        Assert.False(result.NadiDoshaActive);
        Assert.Equal(0, result.Kootas[(int)Koota.Nadi].Obtained); // raw score kept
    }

    [Fact]
    public void Nadi_cancelled_when_same_nakshatra_different_sign()
    {
        // Krittika spans Aries and Taurus. Aries–Taurus is also 2/12 Bhakoot; Mars–Venus are not friends, so that stays.
        var result = GunaMilan.Calculate(At(ZodiacSign.Aries, Nakshatra.Krittika, 1), At(ZodiacSign.Taurus, Nakshatra.Krittika, 2));

        Assert.Equal([new DoshaCancellation(Koota.Nadi, DoshaCancellationRule.NadiSameNakshatraDifferentSign)], result.Cancellations);
        Assert.False(result.NadiDoshaActive);
        Assert.True(result.BhakootDoshaActive);
    }

    [Fact]
    public void Nadi_cancelled_when_only_pada_differs_but_not_when_pada_is_same()
    {
        var differentPada = GunaMilan.Calculate(At(ZodiacSign.Taurus, Nakshatra.Rohini, 1), At(ZodiacSign.Taurus, Nakshatra.Rohini, 3));
        var samePada = GunaMilan.Calculate(At(ZodiacSign.Taurus, Nakshatra.Rohini, 2), At(ZodiacSign.Taurus, Nakshatra.Rohini, 2));

        Assert.Equal([new DoshaCancellation(Koota.Nadi, DoshaCancellationRule.NadiSameNakshatraDifferentPada)], differentPada.Cancellations);
        Assert.Empty(samePada.Cancellations);
        Assert.True(samePada.NadiDoshaActive);
        Assert.Equal(differentPada.Total, samePada.Total);
    }

    [Theory]
    [InlineData(ZodiacSign.Aries, ZodiacSign.Scorpio, DoshaCancellationRule.BhakootSameLord)]        // 6/8, both Mars
    [InlineData(ZodiacSign.Taurus, ZodiacSign.Libra, DoshaCancellationRule.BhakootSameLord)]         // 6/8, both Venus
    [InlineData(ZodiacSign.Capricorn, ZodiacSign.Aquarius, DoshaCancellationRule.BhakootSameLord)]   // 2/12, both Saturn
    [InlineData(ZodiacSign.Aries, ZodiacSign.Leo, DoshaCancellationRule.BhakootFriendlyLords)]       // 5/9, Mars–Sun
    [InlineData(ZodiacSign.Cancer, ZodiacSign.Leo, DoshaCancellationRule.BhakootFriendlyLords)]      // 2/12, Moon–Sun
    public void Bhakoot_cancellations(ZodiacSign boy, ZodiacSign girl, DoshaCancellationRule rule)
    {
        var result = GunaMilan.Calculate(At(boy, FirstNakshatraIn(boy)), At(girl, FirstNakshatraIn(girl)));

        Assert.True(result.BhakootDosha);
        Assert.Equal(0, result.Kootas[(int)Koota.Bhakoot].Obtained);
        Assert.Contains(new DoshaCancellation(Koota.Bhakoot, rule), result.Cancellations);
        Assert.False(result.BhakootDoshaActive);
    }

    [Theory]
    [InlineData(ZodiacSign.Aries, ZodiacSign.Virgo)]    // 6/8, Mars–Mercury not friends
    [InlineData(ZodiacSign.Leo, ZodiacSign.Capricorn)]  // 6/8, Sun–Saturn enemies
    [InlineData(ZodiacSign.Gemini, ZodiacSign.Cancer)]  // 2/12, Mercury treats Moon as enemy
    public void Bhakoot_not_cancelled(ZodiacSign boy, ZodiacSign girl)
    {
        var result = GunaMilan.Calculate(At(boy, FirstNakshatraIn(boy)), At(girl, FirstNakshatraIn(girl)));

        Assert.True(result.BhakootDosha);
        Assert.DoesNotContain(result.Cancellations, c => c.Dosha == Koota.Bhakoot);
        Assert.True(result.BhakootDoshaActive);
    }

    [Fact]
    public void No_cancellations_without_dosha()
    {
        var result = GunaMilan.Calculate(At(ZodiacSign.Aquarius, Nakshatra.Shatabhisha), At(ZodiacSign.Taurus, Nakshatra.Rohini));

        Assert.False(result.NadiDosha);
        Assert.False(result.BhakootDosha);
        Assert.Empty(result.Cancellations);
    }

    private static Nakshatra FirstNakshatraIn(ZodiacSign sign) =>
        Enum.GetValues<Nakshatra>().First(n => (int)n * 4 / 9 == (int)sign || ((int)n * 4 + 3) / 9 == (int)sign);

    private static ZodiacSign SignOf(Nakshatra n) => (ZodiacSign)((int)n * 4 / 9);
}
