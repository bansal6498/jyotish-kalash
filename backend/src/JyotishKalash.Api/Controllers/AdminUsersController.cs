using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Admin;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Users;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>App users, for admins.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/admin/users")]
[Authorize(Policy = AuthPolicies.AdminAny)]
[Produces("application/json")]
public sealed class AdminUsersController(
    AdminUsersService users,
    AccountDeletionService deletion,
    Application.Astrology.KundliService kundli) : ControllerBase
{
    /// <summary>List users, newest first. Search matches phone digits or name.</summary>
    /// <response code="200">One page of users.</response>
    /// <response code="403">Not an admin token.</response>
    [HttpGet]
    [ProducesResponseType<PagedResult<AdminUserListItem>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    public async Task<ActionResult<PagedResult<AdminUserListItem>>> List([FromQuery] AdminUserListQuery query, CancellationToken cancellationToken) =>
        Ok(await users.ListAsync(query, cancellationToken));

    /// <summary>User details with birth profiles.</summary>
    /// <response code="404">User not found.</response>
    [HttpGet("{id:guid}")]
    [ProducesResponseType<AdminUserDetail>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<AdminUserDetail>> Get(Guid id, CancellationToken cancellationToken) =>
        Ok(await users.GetAsync(id, cancellationToken));

    /// <summary>Block a user: they are signed out everywhere and cannot sign in. Audited.</summary>
    /// <response code="204">Blocked (or already blocked).</response>
    [HttpPost("{id:guid}/block")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<IActionResult> Block(Guid id, CancellationToken cancellationToken)
    {
        await users.BlockAsync(User.GetSubjectId(), id, cancellationToken);
        return NoContent();
    }

    /// <summary>Unblock a user. Audited.</summary>
    /// <response code="204">Unblocked (or already active).</response>
    [HttpPost("{id:guid}/unblock")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<IActionResult> Unblock(Guid id, CancellationToken cancellationToken)
    {
        await users.UnblockAsync(User.GetSubjectId(), id, cancellationToken);
        return NoContent();
    }

    /// <summary>
    /// Owner only: delete a user's account on their request (email or WhatsApp, see the public account-deletion page).
    /// Same rules as <c>DELETE /me</c>: personal data deleted or removed from kept records, sessions revoked. Audited.
    /// </summary>
    /// <response code="204">Deleted.</response>
    /// <response code="403">Not the owner.</response>
    /// <response code="404">User not found or already deleted.</response>
    /// <response code="409"><c>account.open_items</c>: paid bookings or orders still in progress, listed in <c>items</c>.</response>
    [HttpDelete("{id:guid}")]
    [Authorize(Policy = AuthPolicies.OwnerOnly)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        await deletion.DeleteByAdminAsync(User.GetSubjectId(), id, cancellationToken);
        return NoContent();
    }

    /// <summary>Kundli of one of the user's birth profiles (e.g. before a consultation). Uses and fills the same cache as the app.</summary>
    /// <response code="404">User or birth profile not found.</response>
    /// <response code="503">Provider down and nothing cached yet.</response>
    [HttpGet("{id:guid}/kundli/{birthProfileId:guid}")]
    [ProducesResponseType<Application.Astrology.KundliResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable, "application/problem+json")]
    public async Task<ActionResult<Application.Astrology.KundliResponse>> Kundli(Guid id, Guid birthProfileId, CancellationToken cancellationToken) =>
        Ok(await kundli.GetForAdminAsync(id, birthProfileId, cancellationToken));
}
