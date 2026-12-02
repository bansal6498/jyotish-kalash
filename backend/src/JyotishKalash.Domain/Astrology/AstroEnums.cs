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
