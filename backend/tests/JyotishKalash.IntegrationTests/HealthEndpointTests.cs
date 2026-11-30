using System.Net;
using System.Net.Http.Json;
using JyotishKalash.Api.Contracts;

namespace JyotishKalash.IntegrationTests;

public sealed class HealthEndpointTests(ApiFactory factory)
{
    [Fact]
    public async Task GetHealth_IsAnonymous_AndReturnsStatusVersionTime()
    {
        var ct = TestContext.Current.CancellationToken;
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(new Uri("/api/v1/health", UriKind.Relative), ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<HealthResponse>(ct);
        Assert.Equal("ok", body!.Status);
        Assert.Equal(TimeSpan.Zero, body.Time.Offset);
        Assert.True(response.Headers.Contains("X-Correlation-Id"));
    }

    [Fact]
    public async Task CorrelationId_IsEchoed()
    {
        var ct = TestContext.Current.CancellationToken;
        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/v1/health");
        request.Headers.Add("X-Correlation-Id", "abc-123");

        using var response = await client.SendAsync(request, ct);

        Assert.Equal("abc-123", response.Headers.GetValues("X-Correlation-Id").Single());
    }
}
