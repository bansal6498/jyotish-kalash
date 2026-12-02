using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Admin;
using JyotishKalash.Application.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>The signed-in admin.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/admin/me")]
[Authorize(Policy = AuthPolicies.AdminAny)]
[Produces("application/json")]
public sealed class AdminMeController(AdminAccountsService accounts) : ControllerBase
{
    /// <summary>Who am I (used by the admin panel after a page reload).</summary>
    /// <response code="200">Admin profile.</response>
    /// <response code="401">Not signed in, or the account was deactivated.</response>
    [HttpGet]
    [ProducesResponseType<AdminProfileDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    public async Task<ActionResult<AdminProfileDto>> Get(CancellationToken cancellationToken) =>
        Ok(await accounts.GetSelfAsync(User.GetSubjectId(), cancellationToken));
}
