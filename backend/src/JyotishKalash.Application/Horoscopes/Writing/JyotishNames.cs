using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.Application.Horoscopes;

/// <summary>Horoscope text language.</summary>
public enum ContentLanguage
{
    En,
    Hi,
}

/// <summary>
/// English and Hindi names of Rashis, grahas and nakshatras (Hindi spelt as in the app's <c>hi.json</c>), plus the other
/// spellings a text may use. Used to brief the writer and to find positions mentioned in a text.
/// </summary>
public static class JyotishNames
{
    private static readonly string[] SignEn = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
    private static readonly string[] SignSanskrit = ["Mesha", "Vrishabha", "Mithuna", "Karka", "Simha", "Kanya", "Tula", "Vrishchika", "Dhanu", "Makara", "Kumbha", "Meena"];
    private static readonly string[] SignHi = ["मेष", "वृषभ", "मिथुन", "कर्क", "सिंह", "कन्या", "तुला", "वृश्चिक", "धनु", "मकर", "कुंभ", "मीन"];
    private static readonly string[][] SignHiVariants = [[], ["वृष"], [], [], [], [], [], [], [], [], ["कुम्भ"], []];

    private static readonly string[] PlanetEn = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
    private static readonly string[] PlanetHi = ["सूर्य", "चंद्र", "मंगल", "बुध", "गुरु", "शुक्र", "शनि", "राहु", "केतु"];
    private static readonly string[][] PlanetVariants =
    [
        ["Surya", "रवि"],
        ["Chandra", "चंद्रमा", "चन्द्र", "चन्द्रमा"],
        ["Mangal", "Kuja"],
        ["Budh", "Budha"],
        ["Guru", "Brihaspati", "बृहस्पति", "गुरू"],
        ["Shukra"],
        ["Shani", "शनिदेव"],
        [],
        [],
    ];

    private static readonly string[] NakshatraEn =
    [
        "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha",
        "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula",
        "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati",
    ];

    private static readonly string[] NakshatraHi =
    [
        "अश्विनी", "भरणी", "कृत्तिका", "रोहिणी", "मृगशिरा", "आर्द्रा", "पुनर्वसु", "पुष्य", "आश्लेषा", "मघा",
        "पूर्वा फाल्गुनी", "उत्तरा फाल्गुनी", "हस्त", "चित्रा", "स्वाति", "विशाखा", "अनुराधा", "ज्येष्ठा", "मूल",
        "पूर्वाषाढ़ा", "उत्तराषाढ़ा", "श्रवण", "धनिष्ठा", "शतभिषा", "पूर्वा भाद्रपद", "उत्तरा भाद्रपद", "रेवती",
    ];

    /// <summary>Hindi ordinal words for houses 1–12 (as in "पंचम भाव").</summary>
    public static readonly IReadOnlyList<string> HouseOrdinalHi = ["प्रथम", "द्वितीय", "तृतीय", "चतुर्थ", "पंचम", "षष्ठ", "सप्तम", "अष्टम", "नवम", "दशम", "एकादश", "द्वादश"];

    /// <summary>English ordinal words for houses 1–12.</summary>
    public static readonly IReadOnlyList<string> HouseOrdinalEn = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth"];

    public static string Sign(ZodiacSign sign, ContentLanguage language) =>
        language == ContentLanguage.Hi ? SignHi[(int)sign] : $"{SignEn[(int)sign]} ({SignSanskrit[(int)sign]})";

    public static string Planet(Planet planet, ContentLanguage language) =>
        language == ContentLanguage.Hi ? PlanetHi[(int)planet] : PlanetEn[(int)planet];

    public static string Nakshatra(Nakshatra nakshatra, ContentLanguage language) =>
        language == ContentLanguage.Hi ? NakshatraHi[(int)nakshatra] : NakshatraEn[(int)nakshatra];

    /// <summary>Every way a text may name the sign, in either language.</summary>
    public static IEnumerable<string> SignSpellings(ZodiacSign sign) =>
        new[] { SignEn[(int)sign], SignSanskrit[(int)sign], SignHi[(int)sign] }.Concat(SignHiVariants[(int)sign]);

    /// <summary>Every way a text may name the graha, in either language.</summary>
    public static IEnumerable<string> PlanetSpellings(Planet planet) =>
        new[] { PlanetEn[(int)planet], PlanetHi[(int)planet] }.Concat(PlanetVariants[(int)planet]);
}
