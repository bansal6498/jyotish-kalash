using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Auth;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Auth;

/// <summary>Phone-OTP login: Firebase verifies the phone on the device, we verify the ID token and issue our own tokens.</summary>
public sealed class UserAuthService(
    IAppDbContext db,
    IFirebaseTokenVerifier firebase,
    IAccessTokenIssuer accessTokens,
    RefreshTokenService refreshTokens,
    TimeProvider timeProvider)
{
    public async Task<FirebaseLoginResponse> LoginWithFirebaseAsync(FirebaseLoginRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var identity = await firebase.VerifyAsync(request.IdToken, cancellationToken);
        if (string.IsNullOrEmpty(identity.PhoneNumber))
        {
            throw new UnauthorizedException("auth.phone_required", "The Firebase account has no verified phone number.");
        }

        // Soft-deleted accounts are excluded by the query filter, so a deleted user signing in again starts fresh.
        var user = await db.Users.FirstOrDefaultAsync(u => u.PhoneNumber == identity.PhoneNumber, cancellationToken);
        var isNewUser = user is null;
        if (user is null)
        {
            user = new User { PhoneNumber = identity.PhoneNumber, FirebaseUid = identity.Uid };
            db.Users.Add(user);
        }
        else if (user.Status == UserStatus.Blocked)
        {
            throw UserBlocked();
        }

        user.FirebaseUid = identity.Uid;
        user.LastLoginAt = timeProvider.GetUtcNow();

        var tokens = Issue(user.Id);
        await db.SaveChangesAsync(cancellationToken);

        var profileComplete = !isNewUser
            && user.Name is not null
            && await db.BirthProfiles.AnyAsync(p => p.UserId == user.Id && p.IsPrimary, cancellationToken);

        return new FirebaseLoginResponse(tokens, isNewUser, profileComplete);
    }

    public async Task<AuthTokens> RefreshAsync(RefreshRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var rotated = await refreshTokens.RotateAsync(request.RefreshToken, TokenOwnerType.User, cancellationToken);
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == rotated.OwnerId, cancellationToken)
            ?? throw new UnauthorizedException("auth.invalid_refresh_token", "Refresh token is invalid or expired.");
        if (user.Status == UserStatus.Blocked)
        {
            throw UserBlocked();
        }

        var access = accessTokens.IssueForUser(user.Id);
        await db.SaveChangesAsync(cancellationToken);
        return new AuthTokens(access.Token, access.ExpiresAt, rotated.Token.Token, rotated.Token.ExpiresAt);
    }

    public async Task LogoutAsync(LogoutRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        await refreshTokens.RevokeAsync(request.RefreshToken, TokenOwnerType.User, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
    }

    private AuthTokens Issue(Guid userId)
    {
        var access = accessTokens.IssueForUser(userId);
        var refresh = refreshTokens.Issue(TokenOwnerType.User, userId);
        return new AuthTokens(access.Token, access.ExpiresAt, refresh.Token, refresh.ExpiresAt);
    }

    internal static ForbiddenException UserBlocked() => new("user.blocked", "This account has been blocked.");
}
