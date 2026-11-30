using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Places;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>Birth place lookup (GeoNames India data, CC BY 4.0).</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/places")]
[Authorize(Policy = AuthPolicies.AnyAuthenticated)]
[Produces("application/json")]
public sealed class PlacesController(PlaceSearchService places) : ControllerBase
{
    /// <summary>Search Indian places by name prefix. Bigger places and district/state seats rank first.</summary>
    /// <response code="200">Matching places (may be empty).</response>
    /// <response code="400">Query too short or limit out of range.</response>
    [HttpGet("search")]
    [ProducesResponseType<IReadOnlyList<PlaceDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<IReadOnlyList<PlaceDto>>> Search([FromQuery] PlaceSearchQuery query, CancellationToken cancellationToken) =>
        Ok(await places.SearchAsync(query, cancellationToken));
}
