using JyotishKalash.Api.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using OpenTelemetry.Metrics;
using OpenTelemetry.Trace;

namespace JyotishKalash.IntegrationTests;

public sealed class TelemetryTests
{
    private static IConfiguration Config(string? connectionString) => new ConfigurationBuilder()
        .AddInMemoryCollection(new Dictionary<string, string?> { [Telemetry.ConnectionStringSetting] = connectionString })
        .Build();

    [Fact]
    public void Off_without_a_connection_string()
    {
        var services = new ServiceCollection().AddLogging();
        services.AddTelemetry(Config(null));
        using var provider = services.BuildServiceProvider();

        Assert.Null(provider.GetService<TracerProvider>());
    }

    [Fact]
    public void On_with_a_connection_string_and_exports_our_meter()
    {
        var services = new ServiceCollection().AddLogging();
        services.AddTelemetry(Config("InstrumentationKey=00000000-0000-0000-0000-000000000000;IngestionEndpoint=https://127.0.0.1:1/"));
        using var provider = services.BuildServiceProvider();

        Assert.NotNull(provider.GetService<TracerProvider>());
        Assert.NotNull(provider.GetService<MeterProvider>());
    }
}
