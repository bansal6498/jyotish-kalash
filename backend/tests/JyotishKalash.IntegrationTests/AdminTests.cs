using System.Net;
using System.Net.Http.Json;
using JyotishKalash.Application.Admin;
using JyotishKalash.Application.Auth;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Admins;
using JyotishKalash.Domain.Users;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace JyotishKalash.IntegrationTests;

public sealed class AdminTests(ApiFactory factory)
{
    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;

    [Fact]
    public async Task Seed_CreatedOneAstrologer_AndBothAdmins()
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var astrologer = await db.Astrologers.SingleAsync(_ct);
        // Only the two seeded accounts: other tests in this collection add admins, and test order varies.
        string[] seeded = [ApiFactory.AstrologerEmail, ApiFactory.OwnerEmail];
        var admins = await db.AdminUsers.Where(a => seeded.Contains(a.Email)).OrderBy(a => a.Email).ToListAsync(_ct);

        Assert.Equal(2, admins.Count);
        Assert.Equal(AdminRole.Astrologer, admins[0].Role);
        Assert.Equal(astrologer.Id, admins[0].AstrologerId);
        Assert.Equal(AdminRole.Owner, admins[1].Role);
        Assert.All(admins, a => Assert.DoesNotContain("password", a.PasswordHash, StringComparison.OrdinalIgnoreCase));
    }

    [Theory]
    [InlineData(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword, AdminRole.Owner)]
    [InlineData(ApiFactory.AstrologerEmail, ApiFactory.AstrologerPassword, AdminRole.Astrologer)]
    public async Task AdminLogin_Works(string email, string password, AdminRole role)
    {
        using var client = factory.CreateClient();

        var login = await client.LoginAdminAsync(email.ToUpperInvariant(), password, _ct);

        Assert.Equal(role, login.Admin.Role);
        Assert.False(string.IsNullOrEmpty(login.Tokens.AccessToken));
    }

    [Fact]
    public async Task AdminLogin_WrongPassword_Returns401()
    {
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync("/api/v1/admin/auth/login", new AdminLoginRequest(ApiFactory.OwnerEmail, "wrong-password"), _ct);

        var problem = await response.ReadProblemAsync(HttpStatusCode.Unauthorized, _ct);
        Assert.Equal("auth.invalid_credentials", problem.GetProperty("code").GetString());
    }

    [Fact]
    public async Task AdminRefresh_RotatesAndLogoutRevokes()
    {
        using var client = factory.CreateClient();
        var login = await client.LoginAdminAsync(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword, _ct);

        using var refresh = await client.PostAsJsonAsync("/api/v1/admin/auth/refresh", new RefreshRequest(login.Tokens.RefreshToken), _ct);
        var tokens = (await refresh.Content.ReadFromJsonAsync<AuthTokens>(TestClient.Json, _ct))!;
        using var logout = await client.PostAsJsonAsync("/api/v1/admin/auth/logout", new LogoutRequest(tokens.RefreshToken), _ct);
        using var again = await client.PostAsJsonAsync("/api/v1/admin/auth/refresh", new RefreshRequest(tokens.RefreshToken), _ct);

        Assert.Equal(HttpStatusCode.OK, refresh.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, logout.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, again.StatusCode);
    }

    [Fact]
    public async Task AdminEndpoints_RejectUserTokens_With403()
    {
        using var client = factory.CreateClient();
        var login = await client.LoginUserAsync(TestClient.UniquePhone(), _ct);
        client.WithToken(login.Tokens.AccessToken);

        using var response = await client.GetAsync(new Uri("/api/v1/admin/users", UriKind.Relative), _ct);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task UserEndpoints_RejectAdminTokens_With403()
    {
        using var client = factory.CreateClient();
        var login = await client.LoginAdminAsync(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword, _ct);
        client.WithToken(login.Tokens.AccessToken);

        using var response = await client.GetAsync(new Uri("/api/v1/me", UriKind.Relative), _ct);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task ListUsers_SearchByPhone_AndGetDetail()
    {
        var phone = TestClient.UniquePhone();
        using var user = factory.CreateClient();
        await user.LoginUserAsync(phone, _ct);
        using var admin = factory.CreateClient();
        var login = await admin.LoginAdminAsync(ApiFactory.AstrologerEmail, ApiFactory.AstrologerPassword, _ct);
        admin.WithToken(login.Tokens.AccessToken);

        var page = await admin.GetFromJsonAsync<PagedResult<AdminUserListItem>>(
            $"/api/v1/admin/users?search={phone[3..]}&page=1&pageSize=10", TestClient.Json, _ct);
        var item = Assert.Single(page!.Items);
        Assert.Equal(phone, item.PhoneNumber);

        var detail = await admin.GetFromJsonAsync<AdminUserDetail>($"/api/v1/admin/users/{item.Id}", TestClient.Json, _ct);
        Assert.Equal(phone, detail!.PhoneNumber);
    }

    [Fact]
    public async Task ListUsers_InvalidPaging_Returns400()
    {
        using var admin = factory.CreateClient();
        var login = await admin.LoginAdminAsync(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword, _ct);
        admin.WithToken(login.Tokens.AccessToken);

        using var response = await admin.GetAsync(new Uri("/api/v1/admin/users?page=0&pageSize=500", UriKind.Relative), _ct);

        var errors = (await response.ReadProblemAsync(HttpStatusCode.BadRequest, _ct)).GetProperty("errors");
        Assert.True(errors.TryGetProperty("page", out _));
        Assert.True(errors.TryGetProperty("pageSize", out _));
    }

    [Fact]
    public async Task BlockUser_SignsOutAndRefuses_UnblockRestores_AndIsAudited()
    {
        var phone = TestClient.UniquePhone();
        using var user = factory.CreateClient();
        var userLogin = await user.LoginUserAsync(phone, _ct);
        user.WithToken(userLogin.Tokens.AccessToken);
        var me = await user.GetFromJsonAsync<Application.Users.MeDto>("/api/v1/me", TestClient.Json, _ct);

        using var admin = factory.CreateClient();
        var adminLogin = await admin.LoginAdminAsync(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword, _ct);
        admin.WithToken(adminLogin.Tokens.AccessToken);

        using var block = await admin.PostAsync(new Uri($"/api/v1/admin/users/{me!.Id}/block", UriKind.Relative), null, _ct);
        Assert.Equal(HttpStatusCode.NoContent, block.StatusCode);

        using var meBlocked = await user.GetAsync(new Uri("/api/v1/me", UriKind.Relative), _ct);
        var problem = await meBlocked.ReadProblemAsync(HttpStatusCode.Forbidden, _ct);
        Assert.Equal("user.blocked", problem.GetProperty("code").GetString());

        using var refresh = await user.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshRequest(userLogin.Tokens.RefreshToken), _ct);
        Assert.Equal(HttpStatusCode.Unauthorized, refresh.StatusCode);

        using var relogin = await factory.CreateClient().PostAsJsonAsync("/api/v1/auth/firebase", new FirebaseLoginRequest(FakeFirebaseVerifier.TokenFor(phone)), _ct);
        Assert.Equal(HttpStatusCode.Forbidden, relogin.StatusCode);

        using var unblock = await admin.PostAsync(new Uri($"/api/v1/admin/users/{me.Id}/unblock", UriKind.Relative), null, _ct);
        Assert.Equal(HttpStatusCode.NoContent, unblock.StatusCode);
        await factory.CreateClient().LoginUserAsync(phone, _ct);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var actions = await db.AuditLogs.Where(a => a.EntityId == me.Id.ToString()).Select(a => a.Action).ToListAsync(_ct);
        Assert.Equal(["user.block", "user.unblock"], actions.Order());
        Assert.Equal(UserStatus.Active, (await db.Users.SingleAsync(u => u.Id == me.Id, _ct)).Status);
    }
}
