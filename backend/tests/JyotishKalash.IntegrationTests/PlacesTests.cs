using System.Net;
using System.Net.Http.Json;
using JyotishKalash.Application.Places;

namespace JyotishKalash.IntegrationTests;

public sealed class PlacesTests(ApiFactory factory)
{
    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;

    private async Task<HttpClient> SignedInAsync()
    {
        var client = factory.CreateClient();
        var login = await client.LoginUserAsync(TestClient.UniquePhone(), _ct);
        return client.WithToken(login.Tokens.AccessToken);
    }

    [Fact]
    public async Task Search_RanksBiggerPlaceFirst_AndReturnsTimeZone()
    {
        using var client = await SignedInAsync();

        var results = await client.GetFromJsonAsync<List<PlaceDto>>("/api/v1/places/search?q=kanp", TestClient.Json, _ct);

        Assert.Equal(2, results!.Count);
        Assert.Equal("Kanpur, Kanpur Nagar, Uttar Pradesh", results[0].DisplayName);
        Assert.Equal("Asia/Kolkata", results[0].TimeZoneId);
        Assert.Equal("India", results[0].Country);
    }

    [Fact]
    public async Task Search_WithArea_Narrows()
    {
        using var client = await SignedInAsync();

        var results = await client.GetFromJsonAsync<List<PlaceDto>>("/api/v1/places/search?q=kanpur,%20jammu", TestClient.Json, _ct);

        Assert.Equal("Kathua", Assert.Single(results!).District);
    }

    [Fact]
    public async Task Search_TooShort_Returns400()
    {
        using var client = await SignedInAsync();

        using var response = await client.GetAsync(new Uri("/api/v1/places/search?q=k", UriKind.Relative), _ct);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Search_RequiresAuth()
    {
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(new Uri("/api/v1/places/search?q=kanpur", UriKind.Relative), _ct);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
