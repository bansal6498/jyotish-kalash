using JyotishKalash.Domain.Common;

namespace JyotishKalash.Domain.Auth;

public enum TokenOwnerType
{
    User,
    Admin,
}

/// <summary>
/// A refresh token. Only the SHA-256 hash is stored. Each use rotates it: the old token is revoked and
/// points to its replacement. All tokens descending from one login share a <see cref="FamilyId"/>.
/// </summary>
public sealed class RefreshToken : Entity
{
    public TokenOwnerType OwnerType { get; set; }

    public Guid OwnerId { get; set; }

    public required string TokenHash { get; set; }

    /// <summary>Id of the first token issued at login; used to revoke the whole chain on reuse.</summary>
    public Guid FamilyId { get; set; }

    public DateTimeOffset ExpiresAt { get; set; }

    public DateTimeOffset? RevokedAt { get; set; }

    public Guid? ReplacedById { get; set; }

    public bool IsActive(DateTimeOffset now) => RevokedAt is null && ExpiresAt > now;
}
