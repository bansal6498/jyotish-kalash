using System.Net;
using System.Net.Http.Json;
using JyotishKalash.Api.Contracts;
using Microsoft.AspNetCore.Mvc.Testing;

namespace JyotishKalash.IntegrationTests;

public sealed class HealthEndpointTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task GetHealth_ReturnsOkWithStatusVersionAndTime()
    {
        var ct = TestContext.Current.CancellationToken;
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(new Uri("/api/v1/health", UriKind.Relative), ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<HealthResponse>(ct);
        Assert.NotNull(body);
        Assert.Equal("ok", body.Status);
        Assert.False(string.IsNullOrWhiteSpace(body.Version));
        Assert.Equal(TimeSpan.Zero, body.Time.Offset);
    }

    [Fact]
    public async Task GetHealth_UsesCamelCaseJson()
    {
        var ct = TestContext.Current.CancellationToken;
        using var client = factory.CreateClient();

        var json = await client.GetStringAsync(new Uri("/api/v1/health", UriKind.Relative), ct);

        Assert.Contains("\"status\":", json, StringComparison.Ordinal);
        Assert.Contains("\"version\":", json, StringComparison.Ordinal);
        Assert.Contains("\"time\":", json, StringComparison.Ordinal);
    }
}
