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
}
