namespace JyotishKalash.Application.Astrology;

/// <summary>Astrology settings (<c>Astrology</c> section). Changing any of them makes cached charts recalculate on next view.</summary>
public sealed class AstrologyOptions
{
    public const string SectionName = "Astrology";

    /// <summary>Provider ayanamsa id. Default Lahiri (pending the astrologer's confirmation).</summary>
    public string Ayanamsa { get; set; } = "LAHIRI";

    /// <summary><c>Mean</c> or <c>True</c> Rahu/Ketu. VedAstro supports only the mean node.</summary>
    public string NodeType { get; set; } = "Mean";

    /// <summary>Year length for dasha dates: <c>TrueSiderealSolar</c> (astrologer's choice), <c>MeanTropical</c> or <c>Fixed360Days</c>.</summary>
    public string DasaYearConvention { get; set; } = "TrueSiderealSolar";

    /// <summary>Zone that defines "today" for horoscopes and the default Panchang date.</summary>
    public string HomeTimeZoneId { get; set; } = "Asia/Kolkata";

    /// <summary>Transit tables (Saturn) start here (UTC). Covers the earliest birth date the API accepts.</summary>
    public DateOnly TransitTableStart { get; set; } = new(1900, 1, 1);

    /// <summary>Transit tables end here (UTC): latest birth date the API accepts + 100 years.</summary>
    public DateOnly TransitTableEnd { get; set; } = new(2201, 1, 1);

    /// <summary>Build missing or outdated transit tables in the background at startup.</summary>
    public bool BuildTransitTablesOnStartup { get; set; } = true;
}

/// <summary>VedAstro is down and nothing is cached. Maps to 503.</summary>
public sealed class AstrologyUnavailableException()
    : Common.AppException(503, "astrology.unavailable", "Astrology calculations are temporarily unavailable. Please try again in a few minutes.");
