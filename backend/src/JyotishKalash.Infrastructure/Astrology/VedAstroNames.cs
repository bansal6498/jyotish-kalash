using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.Infrastructure.Astrology;

/// <summary>VedAstro's spellings (from its public enums and live responses) mapped to our own enums.</summary>
internal static class VedAstroNames
{
    // VedAstro ConstellationName, Aswini (1) .. Revathi (27).
    private static readonly string[] Constellations =
    [
        "Aswini", "Bharani", "Krithika", "Rohini", "Mrigasira", "Aridra", "Punarvasu", "Pushyami", "Aslesha", "Makha",
        "Pubba", "Uttara", "Hasta", "Chitta", "Swathi", "Vishhaka", "Anuradha", "Jyesta", "Moola", "Poorvashada",
        "Uttarashada", "Sravana", "Dhanishta", "Satabhisha", "Poorvabhadra", "Uttarabhadra", "Revathi",
    ];

    // VedAstro NithyaYogaName, Vishkambha (1) .. Vaidhriti (27).
    private static readonly string[] Yogas =
    [
        "Vishkambha", "Priti", "Ayushman", "Saubhagya", "Sobhana", "Atiganda", "Sukarma", "Dhriti", "Soola", "Ganda",
        "Vriddha", "Dhruva", "Vyagatha", "Harshana", "Vajra", "Siddhi", "Vyatapata", "Variyan", "Parigha", "Siva",
        "Siddha", "Sadhya", "Subha", "Sukla", "Brahma", "Indra", "Vaidhriti",
    ];

    // VedAstro Karana enum order matches ours.
    private static readonly string[] Karanas =
        ["Bava", "Balava", "Kaulava", "Taitula", "Garija", "Vanija", "Visti", "Sakuna", "Chatushpada", "Naga", "Kimstughna"];

    // VedAstro LunarMonth, Chaitra .. Phaalguna; "...Adhika" for the extra month.
    private static readonly string[] Months =
        ["Chaitra", "Vaisaakha", "Jyeshtha", "Aashaadha", "Sraavana", "Bhaadrapada", "Aaswayuja", "Kaarteeka", "Maargasira", "Pushya", "Maagha", "Phaalguna"];

    public static Nakshatra Nakshatra(string name) =>
        (Nakshatra)IndexOf(Constellations, name, Enum.GetNames<Nakshatra>(), "constellation");

    public static Yoga Yoga(string name) => (Yoga)IndexOf(Yogas, name, Enum.GetNames<Yoga>(), "yoga");

    public static Karana Karana(string name) => (Karana)IndexOf(Karanas, name, Enum.GetNames<Karana>(), "karana");

    public static (LunarMonth Month, bool IsAdhika) Month(string name)
    {
        var adhika = name.EndsWith("Adhika", StringComparison.OrdinalIgnoreCase);
        var baseName = adhika ? name[..^"Adhika".Length] : name;
        return ((LunarMonth)IndexOf(Months, baseName, Enum.GetNames<LunarMonth>(), "lunar month"), adhika);
    }

    public static ZodiacSign Sign(string name) => Parse<ZodiacSign>(name, "sign");

    public static Planet Planet(string name) => Parse<Planet>(name, "planet");

    public static DayOfWeek Weekday(string name) => Parse<DayOfWeek>(name, "weekday");

    private static T Parse<T>(string name, string what)
        where T : struct, Enum =>
        Enum.TryParse<T>(name.Trim(), ignoreCase: true, out var value) && Enum.IsDefined(value)
            ? value
            : throw new FormatException($"Unknown VedAstro {what} '{name}'.");

    private static int IndexOf(string[] vedAstroNames, string name, string[] ourNames, string what)
    {
        var trimmed = name.Trim();
        var index = Array.FindIndex(vedAstroNames, n => string.Equals(n, trimmed, StringComparison.OrdinalIgnoreCase));
        if (index < 0)
        {
            index = Array.FindIndex(ourNames, n => string.Equals(n, trimmed, StringComparison.OrdinalIgnoreCase));
        }

        return index >= 0 ? index : throw new FormatException($"Unknown VedAstro {what} '{name}'.");
    }
}
