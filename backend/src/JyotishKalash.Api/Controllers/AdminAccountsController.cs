using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Admin;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>Admin panel accounts (owner and astrologer logins). Owner only.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/admin/accounts")]
[Authorize(Policy = AuthPolicies.OwnerOnly)]
[Produces("application/json")]
public sealed class AdminAccountsController(AdminAccountsService accounts) : ControllerBase
{
    /// <summary>List admin accounts, active first.</summary>
    /// <response code="200">Accounts.</response>
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<AdminAccountDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    public async Task<ActionResult<IReadOnlyList<AdminAccountDto>>> List(CancellationToken cancellationToken) =>
        Ok(await accounts.ListAsync(cancellationToken));

    /// <summary>Add an admin. Astrologer admins are linked to the astrologer. Audited.</summary>
    /// <response code="201">Created.</response>
    /// <response code="400">Validation failed.</response>
    /// <response code="409">Email already used.</response>
    [HttpPost]
    [ProducesResponseType<AdminAccountDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminAccountDto>> Create(CreateAdminAccountRequest request, CancellationToken cancellationToken) =>
        StatusCode(StatusCodes.Status201Created, await accounts.CreateAsync(User.GetSubjectId(), request, cancellationToken));

    /// <summary>Deactivate an admin: they are signed out and cannot sign in. You cannot deactivate yourself. Audited.</summary>
    /// <response code="200">Deactivated (or already inactive).</response>
    /// <response code="409">Tried to deactivate yourself.</response>
    [HttpPost("{id:guid}/deactivate")]
    [ProducesResponseType<AdminAccountDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminAccountDto>> Deactivate(Guid id, CancellationToken cancellationToken) =>
        Ok(await accounts.DeactivateAsync(User.GetSubjectId(), id, cancellationToken));

    /// <summary>Reactivate an admin. Audited.</summary>
    /// <response code="200">Active.</response>
    [HttpPost("{id:guid}/activate")]
    [ProducesResponseType<AdminAccountDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<AdminAccountDto>> Activate(Guid id, CancellationToken cancellationToken) =>
        Ok(await accounts.ActivateAsync(User.GetSubjectId(), id, cancellationToken));

    /// <summary>Set a new password for an admin and sign them out everywhere. Audited (the password is not logged).</summary>
    /// <response code="204">Password changed.</response>
    /// <response code="400">Validation failed.</response>
    [HttpPost("{id:guid}/reset-password")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<IActionResult> ResetPassword(Guid id, ResetAdminPasswordRequest request, CancellationToken cancellationToken)
    {
        await accounts.ResetPasswordAsync(User.GetSubjectId(), id, request, cancellationToken);
        return NoContent();
    }
}
