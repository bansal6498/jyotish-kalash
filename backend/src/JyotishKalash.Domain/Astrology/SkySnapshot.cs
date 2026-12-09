using JyotishKalash.Domain.Common;

namespace JyotishKalash.Domain.Astrology;

public enum SkySnapshotStatus
{
    /// <summary>Positions stored.</summary>
    Ok,

    /// <summary>The provider failed; the next run of the horoscope job tries again.</summary>
    Missing,
}

/// <summary>
/// Positions of the nine grahas for one local date at the reference place (default New Delhi, 06:00 IST), as used by the
/// horoscope pipeline. One row per date + place + ayanamsa + provider; a stored date is never fetched again.
/// </summary>
public sealed class SkySnapshotCache : Entity
{
    /// <summary>Local date at the reference place.</summary>
    public DateOnly DateLocal { get; set; }

    /// <summary>Reference latitude/longitude (4 decimals) and time zone, e.g. <c>28.6139,77.2090,Asia/Kolkata</c>.</summary>
    public required string PlaceKey { get; set; }

    public required string Ayanamsa { get; set; }

    public required string Provider { get; set; }

    public SkySnapshotStatus Status { get; set; }

    /// <summary>The moment the positions are for (UTC).</summary>
    public DateTimeOffset Moment { get; set; }

    /// <summary>Provider calls made for this date so far (1 on a first-time success).</summary>
    public int Attempts { get; set; }

    /// <summary>Last provider error (short message, no secrets) while <see cref="Status"/> is Missing.</summary>
    public string? LastError { get; set; }

    public required string SettingsJson { get; set; }

    public required string ResultJson { get; set; }

    public required string RawJson { get; set; }
}
