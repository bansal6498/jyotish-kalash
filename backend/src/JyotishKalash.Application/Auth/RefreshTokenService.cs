using System.Security.Cryptography;
using System.Text;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Auth;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Application.Auth;

public sealed record IssuedRefreshToken(string Token, DateTimeOffset ExpiresAt);

public sealed record RotatedRefreshToken(Guid OwnerId, IssuedRefreshToken Token);

/// <summary>
/// Opaque refresh tokens: 256 random bits, stored as SHA-256 hashes, rotated on every use.
/// Presenting an already-rotated token is treated as theft and revokes the whole token family.
/// </summary>
public sealed class RefreshTokenService(IAppDbContext db, TimeProvider timeProvider, IOptions<AuthOptions> options)
{
    private readonly AuthOptions _options = options.Value;

    /// <summary>Creates the first token of a new family (at login). Caller saves changes.</summary>
    public IssuedRefreshToken Issue(TokenOwnerType ownerType, Guid ownerId) => Add(ownerType, ownerId, familyId: null).Issued;

    /// <summary>Validates and rotates a token. Caller saves changes.</summary>
    /// <exception cref="UnauthorizedException">Unknown, expired, revoked or reused token.</exception>
    public async Task<RotatedRefreshToken> RotateAsync(string rawToken, TokenOwnerType ownerType, CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow();
        var existing = await FindAsync(rawToken, ownerType, cancellationToken)
            ?? throw InvalidToken();

        if (existing.RevokedAt is not null)
        {
            if (existing.ReplacedById is not null)
            {
                // Reuse of a rotated token: someone else may hold the chain. Kill the family.
                await RevokeFamilyAsync(existing.FamilyId, now, cancellationToken);
                await db.SaveChangesAsync(cancellationToken);
            }

            throw InvalidToken();
        }

        if (existing.ExpiresAt <= now)
        {
            throw InvalidToken();
        }

        var (entity, issued) = Add(ownerType, existing.OwnerId, existing.FamilyId);
        existing.RevokedAt = now;
        existing.ReplacedById = entity.Id;

        return new RotatedRefreshToken(existing.OwnerId, issued);
    }

    /// <summary>Revokes a token if it exists and is active. Unknown tokens are ignored (logout is idempotent). Caller saves.</summary>
    public async Task RevokeAsync(string rawToken, TokenOwnerType ownerType, CancellationToken cancellationToken)
    {
        var existing = await FindAsync(rawToken, ownerType, cancellationToken);
        if (existing is { RevokedAt: null })
        {
            existing.RevokedAt = timeProvider.GetUtcNow();
        }
    }

    /// <summary>Revokes every active token of an owner (e.g. when a user is blocked). Caller saves.</summary>
    public async Task RevokeAllAsync(TokenOwnerType ownerType, Guid ownerId, CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow();
        var active = await db.RefreshTokens
            .Where(t => t.OwnerType == ownerType && t.OwnerId == ownerId && t.RevokedAt == null)
            .ToListAsync(cancellationToken);
        foreach (var token in active)
        {
            token.RevokedAt = now;
        }
    }

    public static string Hash(string rawToken) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(rawToken)));

    private (RefreshToken Entity, IssuedRefreshToken Issued) Add(TokenOwnerType ownerType, Guid ownerId, Guid? familyId)
    {
        var raw = Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
        var expiresAt = timeProvider.GetUtcNow().AddDays(_options.RefreshTokenDays);
        var entity = new RefreshToken
        {
            OwnerType = ownerType,
            OwnerId = ownerId,
            TokenHash = Hash(raw),
            ExpiresAt = expiresAt,
        };
        entity.FamilyId = familyId ?? entity.Id;
        db.RefreshTokens.Add(entity);
        return (entity, new IssuedRefreshToken(raw, expiresAt));
    }

    private Task<RefreshToken?> FindAsync(string rawToken, TokenOwnerType ownerType, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(rawToken))
        {
            return Task.FromResult<RefreshToken?>(null);
        }

        var hash = Hash(rawToken);
        return db.RefreshTokens.FirstOrDefaultAsync(t => t.TokenHash == hash && t.OwnerType == ownerType, cancellationToken);
    }

    private async Task RevokeFamilyAsync(Guid familyId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var active = await db.RefreshTokens
            .Where(t => t.FamilyId == familyId && t.RevokedAt == null)
            .ToListAsync(cancellationToken);
        foreach (var token in active)
        {
            token.RevokedAt = now;
        }
    }

    private static string Base64UrlEncode(byte[] bytes) =>
        Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static UnauthorizedException InvalidToken() =>
        new("auth.invalid_refresh_token", "Refresh token is invalid or expired.");
}
