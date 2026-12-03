using System.Security.Claims;
using JyotishKalash.Domain.Admins;
using JyotishKalash.Infrastructure.Auth;

namespace JyotishKalash.Api.Auth;

public static class AuthPolicies
{
    /// <summary>App users (phone login).</summary>
    public const string UserOnly = nameof(UserOnly);

    /// <summary>Any admin: Owner or Astrologer.</summary>
    public const string AdminAny = nameof(AdminAny);

    /// <summary>Owner admins only.</summary>
    public const string OwnerOnly = nameof(OwnerOnly);

    /// <summary>Any signed-in user or admin.</summary>
    public const string AnyAuthenticated = nameof(AnyAuthenticated);

    public static void Configure(Microsoft.AspNetCore.Authorization.AuthorizationOptions options)
    {
        ArgumentNullException.ThrowIfNull(options);

        options.AddPolicy(UserOnly, p => p.RequireAuthenticatedUser().RequireClaim(AuthClaims.TokenUse, AuthClaims.UserToken));
        options.AddPolicy(AdminAny, p => p.RequireAuthenticatedUser()
            .RequireClaim(AuthClaims.TokenUse, AuthClaims.AdminToken)
            .RequireClaim(AuthClaims.Role, nameof(AdminRole.Owner), nameof(AdminRole.Astrologer)));
        options.AddPolicy(OwnerOnly, p => p.RequireAuthenticatedUser()
            .RequireClaim(AuthClaims.TokenUse, AuthClaims.AdminToken)
            .RequireClaim(AuthClaims.Role, nameof(AdminRole.Owner)));
        options.AddPolicy(AnyAuthenticated, p => p.RequireAuthenticatedUser());

        // Secure by default: every endpoint needs a token unless marked [AllowAnonymous].
        options.FallbackPolicy = options.GetPolicy(AnyAuthenticated);
    }

    /// <summary>The token subject (user id or admin id).</summary>
    public static Guid GetSubjectId(this ClaimsPrincipal principal)
    {
        ArgumentNullException.ThrowIfNull(principal);
        var value = principal.FindFirstValue(AuthClaims.Subject);
        return Guid.TryParse(value, out var id) ? id : throw new InvalidOperationException("Access token has no valid subject.");
    }

    /// <summary>The astrologer linked to an astrologer admin's token; null for owners.</summary>
    public static Guid? GetAstrologerId(this ClaimsPrincipal principal)
    {
        ArgumentNullException.ThrowIfNull(principal);
        return Guid.TryParse(principal.FindFirstValue(AuthClaims.AstrologerId), out var id) ? id : null;
    }
}
