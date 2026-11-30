using JyotishKalash.Application.Auth;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Auth;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace JyotishKalash.UnitTests.Auth;

public sealed class RefreshTokenServiceTests
{
    private static readonly Guid OwnerId = Guid.CreateVersion7();
    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;

    private static (RefreshTokenService Service, Infrastructure.Persistence.AppDbContext Db, Microsoft.Extensions.Time.Testing.FakeTimeProvider Clock) Create()
    {
        var clock = TestDb.Clock();
        var db = TestDb.Create(clock);
        return (new RefreshTokenService(db, clock, Options.Create(new AuthOptions())), db, clock);
    }

    [Fact]
    public async Task Issue_StoresOnlyHash_AndExpiresIn30Days()
    {
        var (service, db, clock) = Create();

        var issued = service.Issue(TokenOwnerType.User, OwnerId);
        await db.SaveChangesAsync(_ct);

        var stored = await db.RefreshTokens.SingleAsync(_ct);
        Assert.NotEqual(issued.Token, stored.TokenHash);
        Assert.Equal(RefreshTokenService.Hash(issued.Token), stored.TokenHash);
        Assert.Equal(clock.GetUtcNow().AddDays(30), issued.ExpiresAt);
        Assert.Equal(stored.Id, stored.FamilyId);
    }

    [Fact]
    public async Task Rotate_ReturnsNewToken_AndRevokesOldOne()
    {
        var (service, db, _) = Create();
        var first = service.Issue(TokenOwnerType.User, OwnerId);
        await db.SaveChangesAsync(_ct);

        var rotated = await service.RotateAsync(first.Token, TokenOwnerType.User, _ct);
        await db.SaveChangesAsync(_ct);

        Assert.Equal(OwnerId, rotated.OwnerId);
        Assert.NotEqual(first.Token, rotated.Token.Token);
        var old = await db.RefreshTokens.SingleAsync(t => t.TokenHash == RefreshTokenService.Hash(first.Token), _ct);
        var next = await db.RefreshTokens.SingleAsync(t => t.TokenHash == RefreshTokenService.Hash(rotated.Token.Token), _ct);
        Assert.NotNull(old.RevokedAt);
        Assert.Equal(next.Id, old.ReplacedById);
        Assert.Equal(old.FamilyId, next.FamilyId);
        Assert.Null(next.RevokedAt);
    }

    [Fact]
    public async Task Rotate_ReusedToken_RevokesWholeFamily()
    {
        var (service, db, _) = Create();
        var first = service.Issue(TokenOwnerType.User, OwnerId);
        await db.SaveChangesAsync(_ct);
        var second = await service.RotateAsync(first.Token, TokenOwnerType.User, _ct);
        await db.SaveChangesAsync(_ct);

        // An attacker (or a confused client) replays the first token.
        var ex = await Assert.ThrowsAsync<UnauthorizedException>(() => service.RotateAsync(first.Token, TokenOwnerType.User, _ct));
        Assert.Equal("auth.invalid_refresh_token", ex.Code);

        // The legitimate latest token is now dead too.
        await Assert.ThrowsAsync<UnauthorizedException>(() => service.RotateAsync(second.Token.Token, TokenOwnerType.User, _ct));
        Assert.All(await db.RefreshTokens.ToListAsync(_ct), t => Assert.NotNull(t.RevokedAt));
    }

    [Fact]
    public async Task Rotate_ExpiredToken_Throws()
    {
        var (service, db, clock) = Create();
        var issued = service.Issue(TokenOwnerType.User, OwnerId);
        await db.SaveChangesAsync(_ct);

        clock.Advance(TimeSpan.FromDays(30) + TimeSpan.FromSeconds(1));

        await Assert.ThrowsAsync<UnauthorizedException>(() => service.RotateAsync(issued.Token, TokenOwnerType.User, _ct));
    }

    [Fact]
    public async Task Rotate_TokenOfOtherOwnerType_Throws()
    {
        var (service, db, _) = Create();
        var issued = service.Issue(TokenOwnerType.User, OwnerId);
        await db.SaveChangesAsync(_ct);

        await Assert.ThrowsAsync<UnauthorizedException>(() => service.RotateAsync(issued.Token, TokenOwnerType.Admin, _ct));
    }

    [Theory]
    [InlineData("")]
    [InlineData("not-a-real-token")]
    public async Task Rotate_UnknownToken_Throws(string token)
    {
        var (service, _, _) = Create();
        await Assert.ThrowsAsync<UnauthorizedException>(() => service.RotateAsync(token, TokenOwnerType.User, _ct));
    }

    [Fact]
    public async Task Revoke_MakesTokenUnusable_AndIsIdempotent()
    {
        var (service, db, _) = Create();
        var issued = service.Issue(TokenOwnerType.User, OwnerId);
        await db.SaveChangesAsync(_ct);

        await service.RevokeAsync(issued.Token, TokenOwnerType.User, _ct);
        await service.RevokeAsync(issued.Token, TokenOwnerType.User, _ct);
        await service.RevokeAsync("unknown", TokenOwnerType.User, _ct);
        await db.SaveChangesAsync(_ct);

        await Assert.ThrowsAsync<UnauthorizedException>(() => service.RotateAsync(issued.Token, TokenOwnerType.User, _ct));
    }

    [Fact]
    public async Task RevokeAll_RevokesEveryActiveTokenOfOwner_Only()
    {
        var (service, db, _) = Create();
        var other = Guid.CreateVersion7();
        service.Issue(TokenOwnerType.User, OwnerId);
        service.Issue(TokenOwnerType.User, OwnerId);
        var otherToken = service.Issue(TokenOwnerType.User, other);
        await db.SaveChangesAsync(_ct);

        await service.RevokeAllAsync(TokenOwnerType.User, OwnerId, _ct);
        await db.SaveChangesAsync(_ct);

        Assert.All(await db.RefreshTokens.Where(t => t.OwnerId == OwnerId).ToListAsync(_ct), t => Assert.NotNull(t.RevokedAt));
        var rotated = await service.RotateAsync(otherToken.Token, TokenOwnerType.User, _ct);
        Assert.Equal(other, rotated.OwnerId);
    }
}
