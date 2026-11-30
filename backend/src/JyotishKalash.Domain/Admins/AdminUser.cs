using JyotishKalash.Domain.Common;

namespace JyotishKalash.Domain.Admins;

public enum AdminRole
{
    Owner,
    Astrologer,
}

/// <summary>A web-admin account (email + password).</summary>
public sealed class AdminUser : Entity
{
    public required string Name { get; set; }

    /// <summary>Stored lower-case.</summary>
    public required string Email { get; set; }

    public AdminRole Role { get; set; }

    /// <summary>Set for <see cref="AdminRole.Astrologer"/> accounts.</summary>
    public Guid? AstrologerId { get; set; }

    /// <summary>ASP.NET Identity <c>PasswordHasher</c> hash.</summary>
    public string PasswordHash { get; set; } = string.Empty;

    public bool IsActive { get; set; } = true;

    public DateTimeOffset? LastLoginAt { get; set; }
}
