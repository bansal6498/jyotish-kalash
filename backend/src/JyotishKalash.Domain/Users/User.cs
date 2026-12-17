using JyotishKalash.Domain.Common;

namespace JyotishKalash.Domain.Users;

public enum UserStatus
{
    Active,
    Blocked,
}

/// <summary>An app user, identified by a Firebase-verified phone number.</summary>
public sealed class User : Entity, ISoftDeletable
{
    /// <summary>E.164, e.g. +919876543210.</summary>
    public required string PhoneNumber { get; set; }

    /// <summary>Firebase Auth uid of the phone account.</summary>
    public required string FirebaseUid { get; set; }

    public string? Name { get; set; }

    public string? Email { get; set; }

    public Gender? Gender { get; set; }

    /// <summary>Public URL of the profile picture; null shows the name's initial.</summary>
    public string? PhotoUrl { get; set; }

    public PreferredLanguage PreferredLanguage { get; set; } = PreferredLanguage.En;

    public UserStatus Status { get; set; } = UserStatus.Active;

    public DateTimeOffset? LastLoginAt { get; set; }

    public bool IsDeleted { get; set; }

    public DateTimeOffset? DeletedAt { get; set; }

    public List<BirthProfile> BirthProfiles { get; } = [];

    public List<Address> Addresses { get; } = [];
}
