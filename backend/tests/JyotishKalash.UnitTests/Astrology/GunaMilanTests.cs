using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.UnitTests.Astrology;

public sealed class GunaMilanTests
{
    private static readonly ManglikInfo NotManglik = new(false, false, false, 3, 3, null);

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

    private static ZodiacSign SignOf(Nakshatra n) => (ZodiacSign)((int)n * 4 / 9);
}
