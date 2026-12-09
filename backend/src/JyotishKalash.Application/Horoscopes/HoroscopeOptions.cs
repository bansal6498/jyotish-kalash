using System.Globalization;

namespace JyotishKalash.Application.Horoscopes;

/// <summary>
/// Automatic Rashiphal settings (<c>Horoscopes</c> section). The reference place and time define the sky every horoscope
/// is written from: New Delhi, positions at 06:00 IST, Panchang values at sunrise.
/// </summary>
public sealed class HoroscopeOptions
{
    public const string SectionName = "Horoscopes";

    /// <summary>Label of the reference place, stored in fact sheets.</summary>
    public string ReferenceName { get; set; } = "New Delhi";

    public double ReferenceLatitude { get; set; } = 28.6139;

    public double ReferenceLongitude { get; set; } = 77.2090;

    /// <summary>IANA zone of the reference place; also defines the horoscope date.</summary>
    public string TimeZoneId { get; set; } = "Asia/Kolkata";

    /// <summary>Local time (HH:mm) the daily planet positions are taken at.</summary>
    public string SnapshotTime { get; set; } = "06:00";

    /// <summary>Run the background job (it does nothing until a text generator is configured).</summary>
    public bool AutomationEnabled { get; set; } = true;

    /// <summary>
    /// Local time (HH:mm, in <see cref="TimeZoneId"/>) of the job's one run a day. It also runs once shortly after
    /// start-up, which only fills gaps (for example a day missed during a restart).
    /// </summary>
    public string DailyRunTime { get; set; } = "01:00";

    /// <summary>Daily horoscopes are kept written this many days ahead (today included).</summary>
    public int DailyDaysAhead { get; set; } = 3;

    /// <summary>Next month's horoscopes are written from this day of the month.</summary>
    public int MonthlyFromDay { get; set; } = 20;

    /// <summary>Next year's horoscopes are written from this month (and <see cref="YearlyFromDay"/>).</summary>
    public int YearlyFromMonth { get; set; } = 12;

    public int YearlyFromDay { get; set; } = 1;

    /// <summary>Recent entries of the same Rashi shown to the writer and used by the repetition check.</summary>
    public int RecentDailyEntries { get; set; } = 14;

    public int RecentMonthlyEntries { get; set; } = 3;

    /// <summary>Rewrites after a failed quality check before the entry is left for review.</summary>
    public int MaxRewrites { get; set; } = 2;

    /// <summary>Share (0–1) of a new text's word triples already used by a recent entry above which it is rewritten.</summary>
    public double RepetitionThreshold { get; set; } = 0.25;

    /// <summary>
    /// Publish daily entries that pass every check without review. Off by default: generated entries wait as
    /// NeedsReview until the astrologer publishes the day in the admin panel.
    /// </summary>
    public bool AutoPublishDaily { get; set; }

    /// <summary>As <see cref="AutoPublishDaily"/>, for monthly entries.</summary>
    public bool AutoPublishMonthly { get; set; }

    public bool AutoPublishYearly { get; set; }

    public TimeOnly DailyRunLocalTime => TimeOnly.ParseExact(DailyRunTime, "HH:mm", CultureInfo.InvariantCulture);

    public TimeOnly SnapshotLocalTime => TimeOnly.ParseExact(SnapshotTime, "HH:mm", CultureInfo.InvariantCulture);

    /// <summary>Cache key of the reference place.</summary>
    public string PlaceKey => string.Create(CultureInfo.InvariantCulture, $"{ReferenceLatitude:0.0000},{ReferenceLongitude:0.0000},{TimeZoneId}");
}
