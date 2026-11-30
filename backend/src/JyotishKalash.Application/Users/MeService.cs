using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Users;

public sealed class MeService(IAppDbContext db)
{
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
            user.Name is not null && hasPrimary);
    }
}
