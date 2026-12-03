using JyotishKalash.Domain.Common;

namespace JyotishKalash.Domain.Users;

/// <summary>Birth details for the user or a family member. Time is stored as local wall-clock time + IANA zone.</summary>
public sealed class BirthProfile : Entity
{
    public const int MaxPerUser = 10;

    public Guid UserId { get; set; }

    /// <summary>Relationship label, e.g. Self, Spouse, Son.</summary>
    public required string Label { get; set; }

    public required string Name { get; set; }

    public Gender Gender { get; set; }

    public DateOnly BirthDateLocal { get; set; }

    /// <summary>Null when <see cref="TimeUnknown"/> is true.</summary>
    public TimeOnly? BirthTimeLocal { get; set; }

    public bool TimeUnknown { get; set; }

    public required string PlaceName { get; set; }

    public double Latitude { get; set; }

    public double Longitude { get; set; }

    /// <summary>IANA time zone id, e.g. Asia/Kolkata.</summary>
    public required string TimeZoneId { get; set; }

    public bool IsPrimary { get; set; }

    /// <summary>Two places closer than this (in degrees, about 100 m) are the same birth place.</summary>
    public const double SamePlaceDegrees = 0.001;

    /// <summary>
    /// True when <paramref name="other"/> describes the same birth: same name (case, spacing ignored), date,
    /// time to the minute (or both unknown) and place. Label, gender and the place's text are ignored, so
    /// the same person saved from the Hindi and the English app is still one profile.
    /// </summary>
    public bool IsSameBirthAs(BirthProfile other)
    {
        ArgumentNullException.ThrowIfNull(other);
        return string.Equals(NormalizeName(Name), NormalizeName(other.Name), StringComparison.OrdinalIgnoreCase)
            && BirthDateLocal == other.BirthDateLocal
            && TimeUnknown == other.TimeUnknown
            && (TimeUnknown || ToMinute(BirthTimeLocal) == ToMinute(other.BirthTimeLocal))
            && Math.Abs(Latitude - other.Latitude) < SamePlaceDegrees
            && Math.Abs(Longitude - other.Longitude) < SamePlaceDegrees;
    }

    private static string NormalizeName(string name) =>
        string.Join(' ', name.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));

    private static TimeOnly? ToMinute(TimeOnly? time) =>
        time is { } t ? new TimeOnly(t.Hour, t.Minute) : null;
}
