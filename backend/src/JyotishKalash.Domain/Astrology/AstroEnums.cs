namespace JyotishKalash.Domain.Astrology;

/// <summary>The nine grahas, in the conventional order.</summary>
public enum Planet
{
    Sun,
    Moon,
    Mars,
    Mercury,
    Jupiter,
    Venus,
    Saturn,
    Rahu,
    Ketu,
}

/// <summary>The 27 nakshatras, Ashwini (index 0) to Revati (index 26).</summary>
public enum Nakshatra
{
    Ashwini,
    Bharani,
    Krittika,
    Rohini,
    Mrigashira,
    Ardra,
    Punarvasu,
    Pushya,
    Ashlesha,
    Magha,
    PurvaPhalguni,
    UttaraPhalguni,
    Hasta,
    Chitra,
    Swati,
    Vishakha,
    Anuradha,
    Jyeshtha,
    Mula,
    PurvaAshadha,
    UttaraAshadha,
    Shravana,
    Dhanishta,
    Shatabhisha,
    PurvaBhadrapada,
    UttaraBhadrapada,
    Revati,
}

/// <summary>Divisional charts we show.</summary>
public enum Varga
{
    D1,
    D2,
    D3,
    D7,
    D9,
    D10,
    D12,
}

/// <summary>Planet's dignity in its rasi (D1) sign, strongest first.</summary>
public enum Dignity
{
    Exalted,
    Moolatrikona,
    Own,
    Friend,
    Neutral,
    Enemy,
    Debilitated,
}

public enum Paksha
{
    Shukla,
    Krishna,
}

/// <summary>The 27 nitya yogas, Vishkambha (index 0) to Vaidhriti (index 26).</summary>
public enum Yoga
{
    Vishkambha,
    Priti,
    Ayushman,
    Saubhagya,
    Shobhana,
    Atiganda,
    Sukarma,
    Dhriti,
    Shula,
    Ganda,
    Vriddhi,
    Dhruva,
    Vyaghata,
    Harshana,
    Vajra,
    Siddhi,
    Vyatipata,
    Variyan,
    Parigha,
    Shiva,
    Siddha,
    Sadhya,
    Shubha,
    Shukla,
    Brahma,
    Indra,
    Vaidhriti,
}

/// <summary>The 11 karanas (7 movable, 4 fixed).</summary>
public enum Karana
{
    Bava,
    Balava,
    Kaulava,
    Taitila,
    Gara,
    Vanija,
    Vishti,
    Shakuni,
    Chatushpada,
    Naga,
    Kimstughna,
}

/// <summary>Amanta lunar month, Chaitra first.</summary>
public enum LunarMonth
{
    Chaitra,
    Vaishakha,
    Jyeshtha,
    Ashadha,
    Shravana,
    Bhadrapada,
    Ashwin,
    Kartika,
    Margashirsha,
    Pausha,
    Magha,
    Phalguna,
}

/// <summary>The eight Ashtakoota factors, in their traditional order (maximum points 1 to 8).</summary>
public enum Koota
{
    Varna,
    Vashya,
    Tara,
    Yoni,
    GrahaMaitri,
    Gana,
    Bhakoot,
    Nadi,
}

/// <summary>Approved exceptions that cancel Nadi or Bhakoot dosha. Points are never restored; the cancellation is shown beside the raw score.</summary>
public enum DoshaCancellationRule
{
    /// <summary>Nadi: both Moons in the same sign but different nakshatras.</summary>
    NadiSameSignDifferentNakshatra,

    /// <summary>Nadi: both Moons in the same nakshatra but different signs.</summary>
    NadiSameNakshatraDifferentSign,

    /// <summary>Nadi: same nakshatra and sign, different padas.</summary>
    NadiSameNakshatraDifferentPada,

    /// <summary>Bhakoot: both Moon signs have the same lord (e.g. Aries–Scorpio, Taurus–Libra, Capricorn–Aquarius).</summary>
    BhakootSameLord,

    /// <summary>Bhakoot: the two Moon-sign lords are mutual natural friends.</summary>
    BhakootFriendlyLords,
}

public enum MatchVerdict
{
    /// <summary>Under 18 of 36.</summary>
    NotRecommended,

    /// <summary>18 to 24.</summary>
    Average,

    /// <summary>25 to 32.</summary>
    Good,

    /// <summary>33 to 36.</summary>
    Excellent,
}

/// <summary>
/// Choghadiya muhurtas, in day order (each follows the planetary weekday sequence Sun, Venus, Mercury, Moon, Saturn, Jupiter,
/// Mars). Amrit, Shubh and Labh are auspicious; Char is neutral (good for travel); Udveg, Kaal and Rog are inauspicious.
/// </summary>
public enum Choghadiya
{
    /// <summary>Sun. Inauspicious.</summary>
    Udveg,

    /// <summary>Venus. Neutral.</summary>
    [System.Diagnostics.CodeAnalysis.SuppressMessage("Naming", "CA1720", Justification = "Choghadiya name; serialized as \"char\" in the API.")]
    Char,

    /// <summary>Mercury. Auspicious.</summary>
    Labh,

    /// <summary>Moon. Auspicious.</summary>
    Amrit,

    /// <summary>Saturn. Inauspicious.</summary>
    Kaal,

    /// <summary>Jupiter. Auspicious.</summary>
    Shubh,

    /// <summary>Mars. Inauspicious.</summary>
    Rog,
}
