using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Admins;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Auth;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Auth;

public sealed class AdminAuthService(
    IAppDbContext db,
    IAdminPasswordHasher passwordHasher,
    IAccessTokenIssuer accessTokens,
    RefreshTokenService refreshTokens,
    IAuditLogger audit,
    TimeProvider timeProvider)
{
    public async Task<AdminLoginResponse> LoginAsync(AdminLoginRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var email = request.Email.Trim().ToLowerInvariant();
        var admin = await db.AdminUsers.FirstOrDefaultAsync(a => a.Email == email, cancellationToken);

        // Same error for unknown email, wrong password and inactive account.
        if (admin is null || !admin.IsActive)
        {
            throw InvalidCredentials();
        }

        var (valid, needsRehash) = passwordHasher.Verify(admin, request.Password);
        if (!valid)
        {
            throw InvalidCredentials();
        }

        if (needsRehash)
        {
            admin.PasswordHash = passwordHasher.Hash(admin, request.Password);
        }

        admin.LastLoginAt = timeProvider.GetUtcNow();
        var access = accessTokens.IssueForAdmin(admin);
        var refresh = refreshTokens.Issue(TokenOwnerType.Admin, admin.Id);
        audit.Record(ActorType.Admin, admin.Id, "admin.login", nameof(AdminUser), admin.Id.ToString());
        await db.SaveChangesAsync(cancellationToken);

        return new AdminLoginResponse(
            new AuthTokens(access.Token, access.ExpiresAt, refresh.Token, refresh.ExpiresAt),
            ToDto(admin));
    }

    public async Task<AuthTokens> RefreshAsync(RefreshRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var rotated = await refreshTokens.RotateAsync(request.RefreshToken, TokenOwnerType.Admin, cancellationToken);
        var admin = await db.AdminUsers.FirstOrDefaultAsync(a => a.Id == rotated.OwnerId, cancellationToken);
        if (admin is null || !admin.IsActive)
        {
            throw new UnauthorizedException("auth.invalid_refresh_token", "Refresh token is invalid or expired.");
        }

        var access = accessTokens.IssueForAdmin(admin);
        await db.SaveChangesAsync(cancellationToken);
        return new AuthTokens(access.Token, access.ExpiresAt, rotated.Token.Token, rotated.Token.ExpiresAt);
    }

    public async Task LogoutAsync(LogoutRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        await refreshTokens.RevokeAsync(request.RefreshToken, TokenOwnerType.Admin, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
    }

    public static AdminProfileDto ToDto(AdminUser admin) =>
        new(admin.Id, admin.Name, admin.Email, admin.Role, admin.AstrologerId);

    private static UnauthorizedException InvalidCredentials() =>
        new("auth.invalid_credentials", "Email or password is incorrect.");
}
