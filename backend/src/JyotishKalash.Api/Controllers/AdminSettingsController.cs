using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Settings;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>App settings: support contact, links, maintenance message, minimum app version. Owner only.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/admin/settings")]
[Authorize(Policy = AuthPolicies.OwnerOnly)]
[Produces("application/json")]
public sealed class AdminSettingsController(AppSettingsService settings) : ControllerBase
{
    /// <summary>Get the app settings.</summary>
    /// <response code="200">Settings (empty values until first saved).</response>
    /// <response code="403">Not an owner.</response>
    [HttpGet]
    [ProducesResponseType<AppSettingsDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    public async Task<ActionResult<AppSettingsDto>> Get(CancellationToken cancellationToken) =>
        Ok(await settings.GetAsync(cancellationToken));

    /// <summary>Replace the app settings. Phone numbers are normalised to +91XXXXXXXXXX. Audited with before/after values.</summary>
    /// <response code="200">Saved settings.</response>
    /// <response code="400">Validation failed.</response>
    /// <response code="403">Not an owner.</response>
    [HttpPut]
    [ProducesResponseType<AppSettingsDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    public async Task<ActionResult<AppSettingsDto>> Update(AppSettingsDto request, CancellationToken cancellationToken) =>
        Ok(await settings.UpdateAsync(User.GetSubjectId(), request, cancellationToken));
}
