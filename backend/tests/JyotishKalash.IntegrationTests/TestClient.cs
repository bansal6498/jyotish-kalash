using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using JyotishKalash.Application.Auth;

namespace JyotishKalash.IntegrationTests;

internal static class TestClient
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase) },
    };

    private static int _phoneCounter;

    /// <summary>A phone number no other test uses.</summary>
    public static string UniquePhone() => $"+9197{Interlocked.Increment(ref _phoneCounter) + Random.Shared.Next(10_000_000, 40_000_000):D8}";

    public static async Task<FirebaseLoginResponse> LoginUserAsync(this HttpClient client, string phone, CancellationToken ct)
    {
        using var response = await client.PostAsJsonAsync("/api/v1/auth/firebase", new FirebaseLoginRequest(FakeFirebaseVerifier.TokenFor(phone)), Json, ct);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<FirebaseLoginResponse>(Json, ct))!;
    }

    public static async Task<AdminLoginResponse> LoginAdminAsync(this HttpClient client, string email, string password, CancellationToken ct)
    {
        using var response = await client.PostAsJsonAsync("/api/v1/admin/auth/login", new AdminLoginRequest(email, password), Json, ct);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<AdminLoginResponse>(Json, ct))!;
    }

    public static HttpClient WithToken(this HttpClient client, string accessToken)
    {
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        return client;
    }

    public static async Task<JsonElement> ReadProblemAsync(this HttpResponseMessage response, HttpStatusCode expected, CancellationToken ct)
    {
        Assert.Equal(expected, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        return await response.Content.ReadFromJsonAsync<JsonElement>(ct);
    }
}
