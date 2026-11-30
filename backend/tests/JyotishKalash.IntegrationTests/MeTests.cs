using System.Net;
using System.Net.Http.Json;
using JyotishKalash.Application.Users;
using JyotishKalash.Domain.Common;

namespace JyotishKalash.IntegrationTests;

public sealed class MeTests(ApiFactory factory)
{
    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;

    private static BirthProfileRequest Profile(string name, bool isPrimary = false) =>
        new("Self", name, Gender.Male, new DateOnly(1988, 3, 21), new TimeOnly(5, 45), false,
            "Kanpur, Kanpur Nagar, Uttar Pradesh", 26.46523, 80.34975, "Asia/Kolkata", isPrimary);

    private async Task<HttpClient> SignedInAsync(string? phone = null)
    {
        var client = factory.CreateClient();
        var login = await client.LoginUserAsync(phone ?? TestClient.UniquePhone(), _ct);
        return client.WithToken(login.Tokens.AccessToken);
    }

    [Fact]
    public async Task GetAndUpdateMe()
    {
        var phone = TestClient.UniquePhone();
        using var client = await SignedInAsync(phone);

        var me = await client.GetFromJsonAsync<MeDto>("/api/v1/me", TestClient.Json, _ct);
        Assert.Equal(phone, me!.PhoneNumber);
        Assert.Null(me.Name);

        using var put = await client.PutAsJsonAsync("/api/v1/me",
            new UpdateMeRequest("Ravi Kumar", "Ravi@Example.com", Gender.Male, PreferredLanguage.Hi), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.OK, put.StatusCode);
        var updated = await put.Content.ReadFromJsonAsync<MeDto>(TestClient.Json, _ct);
        Assert.Equal("Ravi Kumar", updated!.Name);
        Assert.Equal("ravi@example.com", updated.Email);
        Assert.Equal(PreferredLanguage.Hi, updated.PreferredLanguage);
        Assert.False(updated.ProfileComplete);
    }

    [Fact]
    public async Task Me_UsesStringEnums()
    {
        using var client = await SignedInAsync();
        using var put = await client.PutAsJsonAsync("/api/v1/me",
            new UpdateMeRequest("Asha", null, Gender.Female, PreferredLanguage.Hi), TestClient.Json, _ct);

        var json = await put.Content.ReadAsStringAsync(_ct);

        Assert.Contains("\"preferredLanguage\":\"hi\"", json, StringComparison.Ordinal);
        Assert.Contains("\"gender\":\"female\"", json, StringComparison.Ordinal);
    }

    [Fact]
    public async Task InvalidUpdate_ReturnsProblemWithFieldErrors()
    {
        using var client = await SignedInAsync();

        using var put = await client.PutAsJsonAsync("/api/v1/me",
            new UpdateMeRequest("", "not-an-email", null, PreferredLanguage.En), TestClient.Json, _ct);

        var problem = await put.ReadProblemAsync(HttpStatusCode.BadRequest, _ct);
        var errors = problem.GetProperty("errors");
        Assert.True(errors.TryGetProperty("name", out _));
        Assert.True(errors.TryGetProperty("email", out _));
        Assert.Equal("validation_failed", problem.GetProperty("code").GetString());
    }

    [Fact]
    public async Task MalformedJson_ReturnsValidationProblem()
    {
        using var client = await SignedInAsync();
        using var content = new StringContent("{\"name\": 5", System.Text.Encoding.UTF8, "application/json");

        using var put = await client.PutAsync(new Uri("/api/v1/me", UriKind.Relative), content, _ct);

        var problem = await put.ReadProblemAsync(HttpStatusCode.BadRequest, _ct);
        Assert.Equal("validation_failed", problem.GetProperty("code").GetString());
        Assert.DoesNotContain("JyotishKalash", problem.GetRawText(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task BirthProfiles_Crud_KeepsExactlyOnePrimary()
    {
        using var client = await SignedInAsync();

        using var create1 = await client.PostAsJsonAsync("/api/v1/me/birth-profiles", Profile("Self"), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, create1.StatusCode);
        Assert.NotNull(create1.Headers.Location);
        var self = (await create1.Content.ReadFromJsonAsync<BirthProfileDto>(TestClient.Json, _ct))!;
        Assert.True(self.IsPrimary);

        using var create2 = await client.PostAsJsonAsync("/api/v1/me/birth-profiles", Profile("Spouse", isPrimary: true), TestClient.Json, _ct);
        var spouse = (await create2.Content.ReadFromJsonAsync<BirthProfileDto>(TestClient.Json, _ct))!;

        var list = await client.GetFromJsonAsync<List<BirthProfileDto>>("/api/v1/me/birth-profiles", TestClient.Json, _ct);
        Assert.Equal(2, list!.Count);
        Assert.Equal(spouse.Id, Assert.Single(list, p => p.IsPrimary).Id);

        using var update = await client.PutAsJsonAsync($"/api/v1/me/birth-profiles/{self.Id}", Profile("Self renamed", isPrimary: true), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.OK, update.StatusCode);

        using var delete = await client.DeleteAsync(new Uri($"/api/v1/me/birth-profiles/{self.Id}", UriKind.Relative), _ct);
        Assert.Equal(HttpStatusCode.NoContent, delete.StatusCode);

        var after = await client.GetFromJsonAsync<List<BirthProfileDto>>("/api/v1/me/birth-profiles", TestClient.Json, _ct);
        Assert.True(Assert.Single(after!).IsPrimary);

        using var missing = await client.GetAsync(new Uri($"/api/v1/me/birth-profiles/{self.Id}", UriKind.Relative), _ct);
        await missing.ReadProblemAsync(HttpStatusCode.NotFound, _ct);
    }

    [Fact]
    public async Task ProfileComplete_AfterNameAndPrimaryProfile()
    {
        var phone = TestClient.UniquePhone();
        using var client = await SignedInAsync(phone);
        await client.PutAsJsonAsync("/api/v1/me", new UpdateMeRequest("Meena", null, Gender.Female, PreferredLanguage.Hi), TestClient.Json, _ct);
        await client.PostAsJsonAsync("/api/v1/me/birth-profiles", Profile("Meena"), TestClient.Json, _ct);

        using var fresh = factory.CreateClient();
        var login = await fresh.LoginUserAsync(phone, _ct);

        Assert.False(login.IsNewUser);
        Assert.True(login.ProfileComplete);
    }

    [Fact]
    public async Task InvalidBirthProfile_ReturnsFieldErrors()
    {
        using var client = await SignedInAsync();

        using var response = await client.PostAsJsonAsync("/api/v1/me/birth-profiles",
            Profile("X") with { BirthTime = null, TimeZoneId = "India Standard Time" }, TestClient.Json, _ct);

        var errors = (await response.ReadProblemAsync(HttpStatusCode.BadRequest, _ct)).GetProperty("errors");
        Assert.True(errors.TryGetProperty("birthTime", out _));
        Assert.True(errors.TryGetProperty("timeZoneId", out _));
    }

    [Fact]
    public async Task Addresses_Crud_KeepsExactlyOneDefault_AndNormalisesPhone()
    {
        using var client = await SignedInAsync();
        var body = new AddressRequest("Ravi", "98765 43210", "12 MG Road", null, "Kanpur", "Uttar Pradesh", "208001", null, false);

        using var c1 = await client.PostAsJsonAsync("/api/v1/me/addresses", body, TestClient.Json, _ct);
        var first = (await c1.Content.ReadFromJsonAsync<AddressDto>(TestClient.Json, _ct))!;
        Assert.True(first.IsDefault);
        Assert.Equal("+919876543210", first.Phone);

        using var c2 = await client.PostAsJsonAsync("/api/v1/me/addresses", body with { Line1 = "Office", IsDefault = true }, TestClient.Json, _ct);
        var second = (await c2.Content.ReadFromJsonAsync<AddressDto>(TestClient.Json, _ct))!;

        using var del = await client.DeleteAsync(new Uri($"/api/v1/me/addresses/{second.Id}", UriKind.Relative), _ct);
        Assert.Equal(HttpStatusCode.NoContent, del.StatusCode);

        var list = await client.GetFromJsonAsync<List<AddressDto>>("/api/v1/me/addresses", TestClient.Json, _ct);
        Assert.Equal(first.Id, Assert.Single(list!).Id);
        Assert.True(list![0].IsDefault);
    }

    [Fact]
    public async Task OtherUsersData_IsNotVisible()
    {
        using var alice = await SignedInAsync();
        using var bob = await SignedInAsync();
        using var created = await alice.PostAsJsonAsync("/api/v1/me/birth-profiles", Profile("Alice"), TestClient.Json, _ct);
        var profile = (await created.Content.ReadFromJsonAsync<BirthProfileDto>(TestClient.Json, _ct))!;

        using var peek = await bob.GetAsync(new Uri($"/api/v1/me/birth-profiles/{profile.Id}", UriKind.Relative), _ct);

        Assert.Equal(HttpStatusCode.NotFound, peek.StatusCode);
    }
}
