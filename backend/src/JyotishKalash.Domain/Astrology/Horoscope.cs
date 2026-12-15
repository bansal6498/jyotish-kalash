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

/// <summary>How long a horoscope covers. Its <c>Date</c> is the first day of the period.</summary>
public enum HoroscopePeriod
{
    Daily,
    Monthly,
    Yearly,
}

public enum HoroscopeStatus
{
    Draft,
    Published,

    /// <summary>Written automatically but not publishable as is (failed a check, or a yearly one awaiting approval).</summary>
    NeedsReview,
}

/// <summary>Who wrote a horoscope.</summary>
public enum HoroscopeSource
{
    /// <summary>Typed in the admin panel.</summary>
    Manual,

    /// <summary>Written by the automatic pipeline from the day's sky data.</summary>
    Generated,
}

/// <summary>
/// A horoscope for one sign and period (day, month or year) in English and Hindi, written by an astrologer or by the
/// automatic pipeline. Generated ones also keep their sections (<see cref="ContentEnJson"/>, <see cref="ContentHiJson"/>)
/// and the facts they were written from; <see cref="TextEn"/>/<see cref="TextHi"/> always hold the plain text.
/// </summary>
public sealed class Horoscope : Entity
{
    public Guid AstrologerId { get; set; }

    public ZodiacSign Sign { get; set; }

    /// <summary>Local (IST) date the horoscope is for: the day, the 1st of the month, or 1 January of the year.</summary>
    public DateOnly Date { get; set; }

    public HoroscopePeriod Period { get; set; } = HoroscopePeriod.Daily;

    public string TextEn { get; set; } = string.Empty;

    public string TextHi { get; set; } = string.Empty;

    public HoroscopeStatus Status { get; set; } = HoroscopeStatus.Draft;

    /// <summary>When it goes (or went) live. A published horoscope with a future time is "scheduled".</summary>
    public DateTimeOffset? PublishedAt { get; set; }

    public HoroscopeSource Source { get; set; } = HoroscopeSource.Manual;

    /// <summary>English sections as JSON (overview, love, career, …); null for texts typed as one block.</summary>
    public string? ContentEnJson { get; set; }

    /// <summary>Hindi sections as JSON; null for texts typed as one block.</summary>
    public string? ContentHiJson { get; set; }

    /// <summary>Generated: the per-Rashi fact sheet (transits, events) the text was written from.</summary>
    public string? FactSheetJson { get; set; }

    /// <summary>Generated: generator, table and style versions, attempts and open issues.</summary>
    public string? GenerationJson { get; set; }

    public DateTimeOffset? GeneratedAt { get; set; }

    /// <summary>Optimistic concurrency: a save based on an older read fails instead of overwriting a newer change
    /// (e.g. an astrologer's edit made while a regeneration was waiting for the text service).</summary>
    public byte[]? RowVersion { get; set; }

    /// <summary>Number of the latest <see cref="HoroscopeVersion"/> (0 = none yet).</summary>
    public int VersionNumber { get; set; }
}
