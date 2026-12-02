using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Uploads;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>Image uploads to Blob Storage.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/admin/uploads")]
[Authorize(Policy = AuthPolicies.AdminAny)]
[Produces("application/json")]
public sealed class AdminUploadsController(UploadService uploads) : ControllerBase
{
    /// <summary>Upload an image (multipart field <c>file</c>; JPEG, PNG or WebP, max 5 MB).</summary>
    /// <remarks>
    /// The server decodes the image, applies its EXIF rotation, shrinks it so the longest side is at most 1600 px,
    /// strips metadata and stores it as JPEG. Returns the public URL to use in other requests (e.g. the astrologer photo). Audited.
    /// </remarks>
    /// <param name="file">The image.</param>
    /// <param name="cancellationToken">Cancellation.</param>
    /// <response code="201">Stored.</response>
    /// <response code="400">Not a valid image, or no file.</response>
    /// <response code="413">Larger than 5 MB.</response>
    /// <response code="415">Not JPEG, PNG or WebP.</response>
    [HttpPost]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(UploadService.MaxBytes + (64 * 1024))]
    [RequestFormLimits(MultipartBodyLengthLimit = UploadService.MaxBytes + (64 * 1024))]
    [ProducesResponseType<UploadResultDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status413PayloadTooLarge, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status415UnsupportedMediaType, "application/problem+json")]
    public async Task<ActionResult<UploadResultDto>> Upload(IFormFile? file, CancellationToken cancellationToken)
    {
        if (file is null)
        {
            throw new InvalidImageException("Attach the image as the multipart field \"file\".");
        }

        await using var stream = file.OpenReadStream();
        var result = await uploads.UploadImageAsync(User.GetSubjectId(), stream, file.Length, file.ContentType, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, result);
    }
}
