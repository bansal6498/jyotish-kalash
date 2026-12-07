using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Astrology;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace JyotishKalash.Api.Controllers;

/// <summary>Kundli (birth chart). Calculated by the astrology provider and cached per birth profile.</summary>
[ApiController]
[Route(ApiRoutes.V1)]
[Authorize(Policy = AuthPolicies.UserOnly)]
[Produces("application/json")]
public sealed class KundliController(KundliService kundli) : ControllerBase
{
    /// <summary>Kundli for one of my birth profiles. Cached; recalculated only when the birth details or settings change.</summary>
    /// <response code="200">The chart. <c>isStale</c> is true if details changed but the provider was down.</response>
    /// <response code="404">Birth profile not found (or not mine).</response>
    /// <response code="503">Provider down and nothing cached yet.</response>
    [HttpGet("me/birth-profiles/{id:guid}/kundli")]
    [EnableRateLimiting(RateLimitPolicies.Astrology)]
    [ProducesResponseType<KundliResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable, "application/problem+json")]
    public async Task<ActionResult<KundliResponse>> ForProfile(Guid id, CancellationToken cancellationToken) =>
        Ok(await kundli.GetForUserAsync(User.GetSubjectId(), id, cancellationToken));

    /// <summary>Kundli for a person who is not saved. Not stored. Open to guests (no login).</summary>
    /// <response code="400">Validation failed.</response>
    /// <response code="503">Provider down.</response>
    [HttpPost("kundli/preview")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitPolicies.Astrology)]
    [ProducesResponseType<KundliResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable, "application/problem+json")]
    public async Task<ActionResult<KundliResponse>> Preview(BirthDetailsRequest request, CancellationToken cancellationToken) =>
        Ok(await kundli.PreviewAsync(request, cancellationToken));
}
