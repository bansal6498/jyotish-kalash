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
public sealed class MeController(MeService me, AccountDeletionService deletion) : ControllerBase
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

    /// <summary>Delete my account.</summary>
    /// <remarks>
    /// Deletes birth profiles (and their Kundlis), addresses, saved matches, notifications, devices and the cart, and
    /// deletes the Firebase sign-in record. Orders, bookings and payments are kept for accounts and tax with the
    /// personal details removed. Every session is signed out. Signing in again with the same phone starts a new account.
    /// Refused with 409 <c>account.open_items</c> while something paid for is still in progress; the response lists
    /// them in <c>items</c>, e.g. <c>[{ "type": "shopOrder", "id": "…", "number": "S-7K2QPM" }]</c>.
    /// </remarks>
    /// <response code="204">Deleted.</response>
    /// <response code="409">`account.open_items`: a confirmed upcoming consultation, an order not yet delivered or a paid pooja not yet performed.</response>
    [HttpDelete]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<IActionResult> Delete(CancellationToken cancellationToken)
    {
        await deletion.DeleteAsync(User.GetSubjectId(), cancellationToken);
        return NoContent();
    }
}
