using JyotishKalash.Application.Auth;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Admins;
using JyotishKalash.Infrastructure.Auth;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;

namespace JyotishKalash.UnitTests.Hardening;

public sealed class AdminLockoutTests
{
    private const string Password = "Str0ng-Passw0rd!42";

    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;
    private readonly FakeTimeProvider _clock = TestDb.Clock();
    private readonly AppDbContext _db;
    private readonly AdminPasswordHasher _hasher = new();
    private readonly AdminAuthService _service;
    private readonly AdminUser _admin;

    public AdminLockoutTests()
    {
        _db = TestDb.Create(_clock);
        _admin = new AdminUser { Name = "Owner", Email = "owner@example.com", Role = AdminRole.Owner };
        _admin.PasswordHash = _hasher.Hash(_admin, Password);
        _db.AdminUsers.Add(_admin);
        _db.SaveChanges();
        _service = new AdminAuthService(_db, _hasher, new FakeAccessTokens(), new RefreshTokenService(_db, _clock, Options.Create(new AuthOptions())),
            new AuditLogger(_db, _clock), _clock);
    }

    private Task<AdminLoginResponse> LoginAsync(string password, string email = "owner@example.com") =>
        _service.LoginAsync(new AdminLoginRequest(email, password), _ct);

    private async Task WrongAsync(int times)
    {
        for (var i = 0; i < times; i++)
        {
            var ex = await Assert.ThrowsAsync<UnauthorizedException>(() => LoginAsync("wrong-password"));
            Assert.Equal("auth.invalid_credentials", ex.Code);
        }
    }

    [Fact]
    public void Domain_rule_locks_on_the_fifth_failure_and_resets_the_counter()
    {
        var admin = new AdminUser { Name = "A", Email = "a@example.com" };
        var now = _clock.GetUtcNow();

        for (var i = 1; i < AdminLockout.MaxFailedAttempts; i++)
        {
            Assert.False(admin.RecordFailedLogin(now));
        }

        Assert.True(admin.RecordFailedLogin(now));
        Assert.Equal(0, admin.FailedLoginCount);
        Assert.True(admin.IsLocked(now));
        Assert.True(admin.IsLocked(now.Add(AdminLockout.LockDuration).AddSeconds(-1)));
        Assert.False(admin.IsLocked(now.Add(AdminLockout.LockDuration)));
    }

    [Fact]
    public async Task Fifth_wrong_password_locks_and_the_right_one_is_refused_while_locked()
    {
        await WrongAsync(AdminLockout.MaxFailedAttempts);

        var ex = await Assert.ThrowsAsync<AppException>(() => LoginAsync(Password));
        Assert.Equal("auth.account_locked", ex.Code);
        Assert.Equal(429, ex.StatusCode);
        Assert.Single(await _db.AuditLogs.Where(l => l.Action == "admin.locked").ToListAsync(_ct));
    }

    [Fact]
    public async Task The_lock_lifts_after_15_minutes()
    {
        await WrongAsync(AdminLockout.MaxFailedAttempts);

        _clock.Advance(AdminLockout.LockDuration);

        var login = await LoginAsync(Password);
        Assert.Equal(_admin.Id, login.Admin.Id);
        Assert.Null((await _db.AdminUsers.SingleAsync(_ct)).LockedUntil);
    }

    [Fact]
    public async Task A_successful_sign_in_clears_earlier_failures()
    {
        await WrongAsync(AdminLockout.MaxFailedAttempts - 1);
        await LoginAsync(Password);
        Assert.Equal(0, (await _db.AdminUsers.SingleAsync(_ct)).FailedLoginCount);

        await WrongAsync(AdminLockout.MaxFailedAttempts - 1);
        await LoginAsync(Password); // still not locked
    }

    [Fact]
    public async Task Unknown_and_inactive_accounts_get_the_same_error_and_are_never_locked()
    {
        var unknown = await Assert.ThrowsAsync<UnauthorizedException>(() => LoginAsync(Password, "nobody@example.com"));
        Assert.Equal("auth.invalid_credentials", unknown.Code);

        _admin.IsActive = false;
        await _db.SaveChangesAsync(_ct);
        for (var i = 0; i < AdminLockout.MaxFailedAttempts + 1; i++)
        {
            var inactive = await Assert.ThrowsAsync<UnauthorizedException>(() => LoginAsync("wrong-password"));
            Assert.Equal("auth.invalid_credentials", inactive.Code);
        }

        Assert.Null((await _db.AdminUsers.SingleAsync(_ct)).LockedUntil);
    }

    private sealed class FakeAccessTokens : IAccessTokenIssuer
    {
        public IssuedAccessToken IssueForUser(Guid userId) => new("user-token", DateTimeOffset.MaxValue);

        public IssuedAccessToken IssueForAdmin(AdminUser admin) => new("admin-token", DateTimeOffset.MaxValue);
    }
}
