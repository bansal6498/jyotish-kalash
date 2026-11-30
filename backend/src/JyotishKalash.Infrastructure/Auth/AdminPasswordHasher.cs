using JyotishKalash.Application.Auth;
using JyotishKalash.Domain.Admins;
using Microsoft.AspNetCore.Identity;

namespace JyotishKalash.Infrastructure.Auth;

/// <summary>ASP.NET Core Identity <see cref="PasswordHasher{TUser}"/> (PBKDF2).</summary>
public sealed class AdminPasswordHasher : IAdminPasswordHasher
{
    private readonly PasswordHasher<AdminUser> _hasher = new();

    public string Hash(AdminUser admin, string password) => _hasher.HashPassword(admin, password);

    public (bool Valid, bool NeedsRehash) Verify(AdminUser admin, string password)
    {
        ArgumentNullException.ThrowIfNull(admin);

        if (string.IsNullOrEmpty(admin.PasswordHash))
        {
            return (false, false);
        }

        var result = _hasher.VerifyHashedPassword(admin, admin.PasswordHash, password);
        return (result != PasswordVerificationResult.Failed, result == PasswordVerificationResult.SuccessRehashNeeded);
    }
}
