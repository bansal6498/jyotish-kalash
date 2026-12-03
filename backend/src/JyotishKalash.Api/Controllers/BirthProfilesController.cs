using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Users;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>My birth profiles (self and family). Max 10; exactly one is primary.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/me/birth-profiles")]
[Authorize(Policy = AuthPolicies.UserOnly)]
[Produces("application/json")]
public sealed class BirthProfilesController(BirthProfileService profiles) : ControllerBase
{
    /// <summary>List my birth profiles (primary first).</summary>
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<BirthProfileDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<BirthProfileDto>>> List(CancellationToken cancellationToken) =>
        Ok(await profiles.ListAsync(User.GetSubjectId(), cancellationToken));

    /// <summary>Get one birth profile.</summary>
    /// <response code="404">Not found (or not mine).</response>
    [HttpGet("{id:guid}")]
    [ProducesResponseType<BirthProfileDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<BirthProfileDto>> Get(Guid id, CancellationToken cancellationToken) =>
        Ok(await profiles.GetAsync(User.GetSubjectId(), id, cancellationToken));

    /// <summary>Add a birth profile. The first one becomes primary automatically.</summary>
    /// <response code="201">Created.</response>
    /// <response code="400">Validation failed.</response>
    /// <response code="409">`birth_profile.duplicate` (same name, date, time and place already saved, in any
    /// language) or `birth_profile.limit_reached` (already 10 profiles).</response>
    [HttpPost]
    [ProducesResponseType<BirthProfileDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<BirthProfileDto>> Create(BirthProfileRequest request, CancellationToken cancellationToken)
    {
        var created = await profiles.CreateAsync(User.GetSubjectId(), request, cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    /// <summary>Replace a birth profile.</summary>
    /// <response code="400">Validation failed.</response>
    /// <response code="404">Not found (or not mine).</response>
    /// <response code="409">`birth_profile.duplicate`: another profile already has these birth details.</response>
    [HttpPut("{id:guid}")]
    [ProducesResponseType<BirthProfileDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<BirthProfileDto>> Update(Guid id, BirthProfileRequest request, CancellationToken cancellationToken) =>
        Ok(await profiles.UpdateAsync(User.GetSubjectId(), id, request, cancellationToken));

    /// <summary>Delete a birth profile. If it was primary, the oldest remaining profile becomes primary.</summary>
    /// <response code="204">Deleted.</response>
    /// <response code="404">Not found (or not mine).</response>
    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        await profiles.DeleteAsync(User.GetSubjectId(), id, cancellationToken);
        return NoContent();
    }
}
