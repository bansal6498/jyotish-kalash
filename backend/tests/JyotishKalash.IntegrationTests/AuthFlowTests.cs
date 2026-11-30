using System.Net;
using System.Net.Http.Json;
using JyotishKalash.Application.Auth;

namespace JyotishKalash.IntegrationTests;

public sealed class AuthFlowTests(ApiFactory factory)
{
    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;

    [Fact]
    public async Task FirstLogin_CreatesUser_SecondLogin_DoesNot()
    {
        using var client = factory.CreateClient();
        var phone = TestClient.UniquePhone();

        var first = await client.LoginUserAsync(phone, _ct);
        var second = await client.LoginUserAsync(phone, _ct);

        Assert.True(first.IsNewUser);
        Assert.False(first.ProfileComplete);
        Assert.False(second.IsNewUser);
        Assert.False(string.IsNullOrEmpty(first.Tokens.AccessToken));
        Assert.False(string.IsNullOrEmpty(first.Tokens.RefreshToken));
    }

    [Fact]
    public async Task InvalidFirebaseToken_Returns401Problem()
    {
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync("/api/v1/auth/firebase", new FirebaseLoginRequest("garbage"), _ct);

        var problem = await response.ReadProblemAsync(HttpStatusCode.Unauthorized, _ct);
        Assert.Equal("auth.firebase_token_invalid", problem.GetProperty("code").GetString());
    }

    [Fact]
    public async Task Refresh_RotatesToken_AndOldTokenStopsWorking()
    {
        using var client = factory.CreateClient();
        var login = await client.LoginUserAsync(TestClient.UniquePhone(), _ct);

        using var refreshed = await client.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshRequest(login.Tokens.RefreshToken), _ct);
        Assert.Equal(HttpStatusCode.OK, refreshed.StatusCode);
        var tokens = await refreshed.Content.ReadFromJsonAsync<AuthTokens>(TestClient.Json, _ct);
        Assert.NotEqual(login.Tokens.RefreshToken, tokens!.RefreshToken);

        // Reusing the old token fails and kills the family, so the new one fails too.
        using var reuse = await client.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshRequest(login.Tokens.RefreshToken), _ct);
        await reuse.ReadProblemAsync(HttpStatusCode.Unauthorized, _ct);
        using var afterReuse = await client.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshRequest(tokens.RefreshToken), _ct);
        await afterReuse.ReadProblemAsync(HttpStatusCode.Unauthorized, _ct);
    }

    [Fact]
    public async Task Logout_RevokesRefreshToken()
    {
        using var client = factory.CreateClient();
        var login = await client.LoginUserAsync(TestClient.UniquePhone(), _ct);

        using var logout = await client.PostAsJsonAsync("/api/v1/auth/logout", new LogoutRequest(login.Tokens.RefreshToken), _ct);
        Assert.Equal(HttpStatusCode.NoContent, logout.StatusCode);

        using var refresh = await client.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshRequest(login.Tokens.RefreshToken), _ct);
        await refresh.ReadProblemAsync(HttpStatusCode.Unauthorized, _ct);
    }

    [Fact]
    public async Task AdminRefreshToken_CannotBeUsedOnUserEndpoint()
    {
        using var client = factory.CreateClient();
        var admin = await client.LoginAdminAsync(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword, _ct);

        using var response = await client.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshRequest(admin.Tokens.RefreshToken), _ct);

        await response.ReadProblemAsync(HttpStatusCode.Unauthorized, _ct);
    }

    [Fact]
    public async Task MissingToken_Returns401_OnProtectedEndpoint()
    {
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(new Uri("/api/v1/me", UriKind.Relative), _ct);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
