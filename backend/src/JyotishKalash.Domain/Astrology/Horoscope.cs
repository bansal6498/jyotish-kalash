using JyotishKalash.Domain.Common;

namespace JyotishKalash.Domain.Astrology;

/// <summary>Moon sign (rashi) used for horoscopes, in zodiac order.</summary>
public enum ZodiacSign
{
    Aries,
    Taurus,
    Gemini,
    Cancer,
    Leo,
    Virgo,
    Libra,
    Scorpio,
    Sagittarius,
    Capricorn,
    Aquarius,
    Pisces,
}

public enum HoroscopePeriod
{
    Daily,
}

public enum HoroscopeStatus
{
    Draft,
    Published,
}

/// <summary>A horoscope text for one sign and date, written by an astrologer in English and Hindi.</summary>
public sealed class Horoscope : Entity
{
    public Guid AstrologerId { get; set; }

    public ZodiacSign Sign { get; set; }

    /// <summary>Local (IST) date the horoscope is for.</summary>
    public DateOnly Date { get; set; }

    public HoroscopePeriod Period { get; set; } = HoroscopePeriod.Daily;

    public string TextEn { get; set; } = string.Empty;

    public string TextHi { get; set; } = string.Empty;

    public HoroscopeStatus Status { get; set; } = HoroscopeStatus.Draft;

    /// <summary>When it goes (or went) live. A published horoscope with a future time is "scheduled".</summary>
    public DateTimeOffset? PublishedAt { get; set; }
}
