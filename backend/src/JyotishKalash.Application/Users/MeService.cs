using JyotishKalash.Application.Common;
using JyotishKalash.Application.Uploads;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Users;

public sealed class MeService(IAppDbContext db, IImageProcessor images, IFileStorage storage)
{
    /// <summary>Longest side of a stored profile picture.</summary>
    public const int PhotoMaxDimension = 512;

    public async Task<MeDto> SetPhotoAsync(Guid userId, Stream content, long length, string? contentType, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(content);
        if (length <= 0)
        {
            throw new InvalidImageException("The file is empty.");
        }

        if (length > UploadService.MaxBytes)
        {
            throw new AppException(413, "upload.too_large", "Images can be at most 5 MB.");
        }

        if (contentType is null || !UploadService.AllowedContentTypes.Contains(contentType))
        {
            throw new AppException(415, "upload.unsupported_type", "Only JPEG, PNG and WebP images are allowed.");
        }

        var user = await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var image = images.Process(content, PhotoMaxDimension);
        await using var stream = new MemoryStream(image.Content, writable: false);
        user.PhotoUrl = await storage.UploadAsync($"profiles/{user.Id:N}/{Guid.CreateVersion7():N}{image.Extension}", stream, image.ContentType, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        return await ToDtoAsync(user, cancellationToken);
    }

    public async Task<MeDto> RemovePhotoAsync(Guid userId, CancellationToken cancellationToken)
    {
        var user = await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        user.PhotoUrl = null;
        await db.SaveChangesAsync(cancellationToken);
        return await ToDtoAsync(user, cancellationToken);
    }

    public async Task<MeDto> GetAsync(Guid userId, CancellationToken cancellationToken)
    {
        var user = await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        return await ToDtoAsync(user, cancellationToken);
    }

    public async Task<MeDto> UpdateAsync(Guid userId, UpdateMeRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var user = await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        user.Name = request.Name.Trim();
        user.Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim().ToLowerInvariant();
        user.Gender = request.Gender;
        user.PreferredLanguage = request.PreferredLanguage;
        await db.SaveChangesAsync(cancellationToken);
        return await ToDtoAsync(user, cancellationToken);
    }

    private async Task<MeDto> ToDtoAsync(User user, CancellationToken cancellationToken)
    {
        var hasPrimary = await db.BirthProfiles.AnyAsync(p => p.UserId == user.Id && p.IsPrimary, cancellationToken);
        return new MeDto(user.Id, user.PhoneNumber, user.Name, user.Email, user.Gender, user.PreferredLanguage,
            user.Name is not null && hasPrimary, user.PhotoUrl);
    }
}
