using JyotishKalash.Api.Http;
using JyotishKalash.Application.Settings;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>Public app configuration for the mobile app.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/app-config")]
[AllowAnonymous]
[Produces("application/json")]
public sealed class AppConfigController(AppSettingsService settings) : ControllerBase
{
    /// <summary>Support contact, links, maintenance mode and minimum app version. No token needed.</summary>
    /// <response code="200">Configuration.</response>
    [HttpGet]
    [ResponseCache(Duration = 60, Location = ResponseCacheLocation.Any)]
    [ProducesResponseType<AppConfigDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<AppConfigDto>> Get(CancellationToken cancellationToken) =>
        Ok(await settings.GetAppConfigAsync(cancellationToken));
}
