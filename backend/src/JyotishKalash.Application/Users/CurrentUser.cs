using JyotishKalash.Application.Auth;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Users;

internal static class CurrentUser
{
    /// <summary>Loads the signed-in user; blocked or deleted users are refused even with a still-valid access token.</summary>
    public static async Task<User> GetActiveAsync(IAppDbContext db, Guid userId, CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, cancellationToken)
            ?? throw new UnauthorizedException("auth.user_not_found", "User no longer exists.");
        return user.Status == UserStatus.Blocked ? throw UserAuthService.UserBlocked() : user;
    }
}
