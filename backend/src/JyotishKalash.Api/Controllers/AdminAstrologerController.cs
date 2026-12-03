using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Astrologers;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>The astrologer's public profile (name, bio, photo, languages).</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/admin/astrologer")]
[Authorize(Policy = AuthPolicies.AdminAny)]
[Produces("application/json")]
public sealed class AdminAstrologerController(AdminAstrologerService astrologers) : ControllerBase
{
    /// <summary>Get the astrologer profile. Astrologer admins get their own; the owner gets the astrologer.</summary>
    /// <response code="200">Profile.</response>
    [HttpGet]
    [ProducesResponseType<AstrologerDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<AstrologerDto>> Get(CancellationToken cancellationToken) =>
        Ok(await astrologers.GetAsync(User.GetAstrologerId(), cancellationToken));

    /// <summary>Replace the astrologer profile. Upload the photo first with <c>POST /admin/uploads</c>. Audited.</summary>
    /// <response code="200">Updated profile.</response>
    /// <response code="400">Validation failed.</response>
    [HttpPut]
    [ProducesResponseType<AstrologerDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<AstrologerDto>> Update(UpdateAstrologerRequest request, CancellationToken cancellationToken) =>
        Ok(await astrologers.UpdateAsync(User.GetSubjectId(), User.GetAstrologerId(), request, cancellationToken));
}
