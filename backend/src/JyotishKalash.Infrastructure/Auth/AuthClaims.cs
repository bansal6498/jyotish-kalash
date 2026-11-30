namespace JyotishKalash.Infrastructure.Auth;

/// <summary>Claim names and values in our access tokens.</summary>
public static class AuthClaims
{
    /// <summary>Subject: user id or admin id.</summary>
    public const string Subject = "sub";

    /// <summary><see cref="UserToken"/> or <see cref="AdminToken"/>.</summary>
    public const string TokenUse = "token_use";

    public const string Role = "role";

    public const string AstrologerId = "astrologer_id";

    public const string UserToken = "user";

    public const string AdminToken = "admin";
}
