namespace JyotishKalash.Infrastructure.Auth;

/// <summary>Firebase Admin SDK settings (<c>Firebase</c> section).</summary>
public sealed class FirebaseOptions
{
    public const string SectionName = "Firebase";

    /// <summary>Firebase project id. Required for ID token verification.</summary>
    public string? ProjectId { get; set; }

    /// <summary>
    /// Service-account key JSON (user-secrets locally, Key Vault in Azure). When empty the SDK uses
    /// Application Default Credentials (e.g. <c>GOOGLE_APPLICATION_CREDENTIALS</c>).
    /// </summary>
    public string? ServiceAccountJson { get; set; }

    /// <summary>Also ask Firebase whether the token was revoked (one extra network call per login).</summary>
    public bool CheckRevoked { get; set; } = true;
}
