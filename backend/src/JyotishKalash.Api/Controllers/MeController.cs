using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Uploads;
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

    /// <summary>Set my profile picture (multipart field <c>file</c>; JPEG, PNG or WebP, max 5 MB).</summary>
    /// <remarks>The image is shrunk to at most 512 px, stripped of metadata and stored as JPEG. Returns the updated profile.</remarks>
    /// <response code="200">Updated profile with <c>photoUrl</c>.</response>
    /// <response code="400">Not a valid image, or no file.</response>
    /// <response code="413">Larger than 5 MB.</response>
    /// <response code="415">Not JPEG, PNG or WebP.</response>
    [HttpPut("photo")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(UploadService.MaxBytes + (64 * 1024))]
    [RequestFormLimits(MultipartBodyLengthLimit = UploadService.MaxBytes + (64 * 1024))]
    [ProducesResponseType<MeDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status413PayloadTooLarge, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status415UnsupportedMediaType, "application/problem+json")]
    public async Task<ActionResult<MeDto>> SetPhoto(IFormFile? file, CancellationToken cancellationToken)
    {
        if (file is null)
        {
            throw new InvalidImageException("Attach the image as the multipart field \"file\".");
        }

        await using var stream = file.OpenReadStream();
        return Ok(await me.SetPhotoAsync(User.GetSubjectId(), stream, file.Length, file.ContentType, cancellationToken));
    }

    /// <summary>Remove my profile picture (the app goes back to showing my initial).</summary>
    /// <response code="200">Updated profile.</response>
    [HttpDelete("photo")]
    [ProducesResponseType<MeDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<MeDto>> RemovePhoto(CancellationToken cancellationToken) =>
        Ok(await me.RemovePhotoAsync(User.GetSubjectId(), cancellationToken));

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
