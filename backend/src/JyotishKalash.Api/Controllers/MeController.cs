using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Users;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>The signed-in user's profile.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/me")]
[Authorize(Policy = AuthPolicies.UserOnly)]
[Produces("application/json")]
public sealed class MeController(MeService me) : ControllerBase
{
    /// <summary>Get my profile.</summary>
    /// <response code="200">Profile.</response>
    /// <response code="403">Account blocked or not a user token.</response>
    [HttpGet]
    [ProducesResponseType<MeDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    public async Task<ActionResult<MeDto>> Get(CancellationToken cancellationToken) =>
        Ok(await me.GetAsync(User.GetSubjectId(), cancellationToken));

    /// <summary>Update my name, email, gender and language.</summary>
    /// <response code="200">Updated profile.</response>
    /// <response code="400">Validation failed.</response>
    [HttpPut]
    [ProducesResponseType<MeDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    public async Task<ActionResult<MeDto>> Update(UpdateMeRequest request, CancellationToken cancellationToken) =>
        Ok(await me.UpdateAsync(User.GetSubjectId(), request, cancellationToken));
}
