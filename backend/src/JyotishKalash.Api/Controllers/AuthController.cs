using JyotishKalash.Api.Http;
using JyotishKalash.Application.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace JyotishKalash.Api.Controllers;

/// <summary>App user sign-in with Firebase phone OTP.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/auth")]
[AllowAnonymous]
[EnableRateLimiting(RateLimitPolicies.Auth)]
[Produces("application/json")]
public sealed class AuthController(UserAuthService auth) : ControllerBase
{
    /// <summary>Exchange a Firebase ID token for our access + refresh tokens. Creates the user on first login.</summary>
    /// <response code="200">Signed in.</response>
    /// <response code="400">Validation failed.</response>
    /// <response code="401">Firebase token invalid, expired or revoked.</response>
    /// <response code="403">Account blocked.</response>
    [HttpPost("firebase")]
    [ProducesResponseType<FirebaseLoginResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    public async Task<ActionResult<FirebaseLoginResponse>> Firebase(FirebaseLoginRequest request, CancellationToken cancellationToken) =>
        Ok(await auth.LoginWithFirebaseAsync(request, cancellationToken));

    /// <summary>Rotate a refresh token: returns a new access + refresh token; the old refresh token stops working.</summary>
    /// <response code="200">New tokens.</response>
    /// <response code="401">Refresh token invalid, expired, revoked or reused.</response>
    /// <response code="403">Account blocked.</response>
    [HttpPost("refresh")]
    [EnableRateLimiting(RateLimitPolicies.AuthRefresh)]
    [ProducesResponseType<AuthTokens>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    public async Task<ActionResult<AuthTokens>> Refresh(RefreshRequest request, CancellationToken cancellationToken) =>
        Ok(await auth.RefreshAsync(request, cancellationToken));

    /// <summary>Revoke a refresh token (sign out on this device). Always succeeds.</summary>
    /// <response code="204">Signed out.</response>
    [HttpPost("logout")]
    [EnableRateLimiting(RateLimitPolicies.AuthRefresh)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<IActionResult> Logout(LogoutRequest request, CancellationToken cancellationToken)
    {
        await auth.LogoutAsync(request, cancellationToken);
        return NoContent();
    }
}
