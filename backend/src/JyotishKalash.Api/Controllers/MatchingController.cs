using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace JyotishKalash.Api.Controllers;

/// <summary>Kundli matching (Ashtakoota Guna Milan, 36 points).</summary>
[ApiController]
[Route(ApiRoutes.V1)]
[Authorize(Policy = AuthPolicies.UserOnly)]
[Produces("application/json")]
public sealed class MatchingController(MatchingService matching, TimeProvider timeProvider) : ControllerBase
{
    /// <summary>Match a boy and a girl from typed-in details without saving it. Open to guests (no login).</summary>
    /// <response code="200">The match; its id is empty because it is not stored.</response>
    /// <response code="400">Validation failed.</response>
    /// <response code="404">A saved birth profile was given (guests have none).</response>
    /// <response code="503">Provider down.</response>
    [HttpPost("matching/preview")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitPolicies.Astrology)]
    [ProducesResponseType<MatchReportDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable, "application/problem+json")]
    public async Task<ActionResult<MatchReportDto>> Preview(MatchRequest request, CancellationToken cancellationToken) =>
        Ok(await matching.PreviewAsync(request, timeProvider.GetUtcNow(), cancellationToken));

    /// <summary>Match a boy and a girl (saved profiles or typed details). Saved to my history.</summary>
    /// <response code="201">The match.</response>
    /// <response code="400">Validation failed.</response>
    /// <response code="404">A birth profile was not found (or not mine).</response>
    /// <response code="503">Provider down.</response>
    [HttpPost("matching")]
    [EnableRateLimiting(RateLimitPolicies.Astrology)]
    [ProducesResponseType<MatchReportDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable, "application/problem+json")]
    public async Task<ActionResult<MatchReportDto>> Create(MatchRequest request, CancellationToken cancellationToken)
    {
        var created = await matching.CreateAsync(User.GetSubjectId(), request, cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    /// <summary>My matches, newest first (the last 50 are kept).</summary>
    [HttpGet("me/matching")]
    [ProducesResponseType<PagedResult<MatchListItem>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<PagedResult<MatchListItem>>> List([FromQuery] PageRequest page, CancellationToken cancellationToken) =>
        Ok(await matching.ListAsync(User.GetSubjectId(), page, cancellationToken));

    /// <summary>One of my matches.</summary>
    /// <response code="404">Not found (or not mine).</response>
    [HttpGet("me/matching/{id:guid}")]
    [ProducesResponseType<MatchReportDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<MatchReportDto>> Get(Guid id, CancellationToken cancellationToken) =>
        Ok(await matching.GetAsync(User.GetSubjectId(), id, cancellationToken));

    /// <summary>Change the birth details of one of my matches and recalculate it. Keeps its id and place in my history.</summary>
    /// <response code="200">The recalculated match.</response>
    /// <response code="400">Validation failed.</response>
    /// <response code="404">Match or a birth profile not found (or not mine).</response>
    /// <response code="503">Provider down; the match is left unchanged.</response>
    [HttpPut("me/matching/{id:guid}")]
    [EnableRateLimiting(RateLimitPolicies.Astrology)]
    [ProducesResponseType<MatchReportDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable, "application/problem+json")]
    public async Task<ActionResult<MatchReportDto>> Update(Guid id, MatchRequest request, CancellationToken cancellationToken) =>
        Ok(await matching.UpdateAsync(User.GetSubjectId(), id, request, cancellationToken));

    /// <summary>Delete one of my matches.</summary>
    /// <response code="204">Deleted.</response>
    /// <response code="404">Not found (or not mine).</response>
    [HttpDelete("me/matching/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        await matching.DeleteAsync(User.GetSubjectId(), id, cancellationToken);
        return NoContent();
    }
}
