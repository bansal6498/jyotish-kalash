using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Admin;
using JyotishKalash.Application.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>The audit log. Owner only.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/admin/audit")]
[Authorize(Policy = AuthPolicies.OwnerOnly)]
[Produces("application/json")]
public sealed class AdminAuditController(AuditLogService audit) : ControllerBase
{
    /// <summary>List audit entries, newest first, with optional filters.</summary>
    /// <response code="200">One page of entries.</response>
    /// <response code="400">Invalid filters or paging.</response>
    [HttpGet]
    [ProducesResponseType<PagedResult<AuditLogItem>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    public async Task<ActionResult<PagedResult<AuditLogItem>>> List([FromQuery] AuditLogQuery query, CancellationToken cancellationToken) =>
        Ok(await audit.ListAsync(query, cancellationToken));

    /// <summary>Actions and entity types present in the log (for filter dropdowns).</summary>
    /// <response code="200">Filter values.</response>
    [HttpGet("filters")]
    [ProducesResponseType<AuditLogFilters>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    public async Task<ActionResult<AuditLogFilters>> Filters(CancellationToken cancellationToken) =>
        Ok(await audit.GetFiltersAsync(cancellationToken));
}
