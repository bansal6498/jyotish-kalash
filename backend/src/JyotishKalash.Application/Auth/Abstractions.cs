using JyotishKalash.Domain.Admins;

namespace JyotishKalash.Application.Auth;

/// <summary>Identity taken from a verified Firebase ID token.</summary>
public sealed record FirebaseIdentity(string Uid, string? PhoneNumber);

/// <summary>Verifies Firebase ID tokens. Throws <see cref="Common.UnauthorizedException"/> when the token is not valid.</summary>
public interface IFirebaseTokenVerifier
{
    Task<FirebaseIdentity> VerifyAsync(string idToken, CancellationToken cancellationToken);
}

/// <summary>Deletes a Firebase Auth user (the phone sign-in record) when its owner deletes their account.</summary>
public interface IFirebaseUserDeleter
{
    /// <summary>Deletes the user; a user that no longer exists counts as deleted.</summary>
    Task DeleteAsync(string uid, CancellationToken cancellationToken);
}

public sealed record IssuedAccessToken(string Token, DateTimeOffset ExpiresAt);

/// <summary>Issues our own signed JWT access tokens.</summary>
public interface IAccessTokenIssuer
{
    IssuedAccessToken IssueForUser(Guid userId);

    IssuedAccessToken IssueForAdmin(AdminUser admin);
}

public interface IAdminPasswordHasher
{
    string Hash(AdminUser admin, string password);

    /// <summary>Returns whether the password matches and whether the stored hash should be upgraded.</summary>
    (bool Valid, bool NeedsRehash) Verify(AdminUser admin, string password);
}

/// <summary>Token lifetimes (<c>Auth</c> section).</summary>
public sealed class AuthOptions
{
    public const string SectionName = "Auth";

    public int AccessTokenMinutes { get; set; } = 15;

    public int RefreshTokenDays { get; set; } = 30;
}
