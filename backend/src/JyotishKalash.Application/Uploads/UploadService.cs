using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Auditing;

namespace JyotishKalash.Application.Uploads;

/// <summary>An uploaded file.</summary>
/// <param name="Url">Public URL of the stored file (Blob Storage / CDN).</param>
/// <param name="ContentType">Stored content type (images are re-encoded as JPEG).</param>
/// <param name="Width">Width in pixels after resizing.</param>
/// <param name="Height">Height in pixels after resizing.</param>
/// <param name="SizeBytes">Stored size in bytes.</param>
public sealed record UploadResultDto(string Url, string ContentType, int Width, int Height, long SizeBytes);

/// <summary>An image decoded, resized and re-encoded on the server.</summary>
public sealed record ProcessedImage(byte[] Content, string ContentType, string Extension, int Width, int Height);

/// <summary>Decodes, auto-rotates (EXIF), resizes and re-encodes images. Throws <see cref="InvalidImageException"/> for non-images.</summary>
public interface IImageProcessor
{
    ProcessedImage Process(Stream input, int maxDimension);
}

/// <summary>Public file storage (Azure Blob Storage; Azurite locally).</summary>
public interface IFileStorage
{
    /// <summary>Stores the file at <paramref name="path"/> and returns its public URL.</summary>
    Task<string> UploadAsync(string path, Stream content, string contentType, CancellationToken cancellationToken);

    /// <summary>True when <paramref name="url"/> points at a file in our storage.</summary>
    bool IsOwnUrl(string url);
}

public sealed class InvalidImageException(string title)
    : AppException(400, "upload.invalid_image", title);

/// <summary>Image uploads from the admin panel.</summary>
public sealed class UploadService(IImageProcessor images, IFileStorage storage, IAuditLogger audit, IAppDbContext db, TimeProvider timeProvider)
{
    public const long MaxBytes = 5 * 1024 * 1024;

    /// <summary>Longest side after resizing. Large enough for full-width banners, small enough for phones.</summary>
    public const int MaxDimension = 1600;

    public static readonly IReadOnlySet<string> AllowedContentTypes =
        new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "image/jpeg", "image/png", "image/webp" };

    public async Task<UploadResultDto> UploadImageAsync(Guid adminId, Stream content, long length, string? contentType, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(content);

        if (length <= 0)
        {
            throw new InvalidImageException("The file is empty.");
        }

        if (length > MaxBytes)
        {
            throw new AppException(413, "upload.too_large", "Images can be at most 5 MB.");
        }

        if (contentType is null || !AllowedContentTypes.Contains(contentType))
        {
            throw new AppException(415, "upload.unsupported_type", "Only JPEG, PNG and WebP images are allowed.");
        }

        // The declared type is only a first filter: the processor decodes the bytes and rejects anything that is not an image.
        var image = images.Process(content, MaxDimension);

        var now = timeProvider.GetUtcNow();
        var path = $"images/{now:yyyy}/{now:MM}/{Guid.CreateVersion7():N}{image.Extension}";
        await using var stream = new MemoryStream(image.Content, writable: false);
        var url = await storage.UploadAsync(path, stream, image.ContentType, cancellationToken);

        audit.Record(ActorType.Admin, adminId, "upload.create", "Upload", path,
            new { url, image.ContentType, image.Width, image.Height, size = image.Content.LongLength });
        await db.SaveChangesAsync(cancellationToken);

        return new UploadResultDto(url, image.ContentType, image.Width, image.Height, image.Content.LongLength);
    }
}
