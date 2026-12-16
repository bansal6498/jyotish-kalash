using JyotishKalash.Application.Common;
using Microsoft.OpenTelemetry;
using OpenTelemetry.Instrumentation.AspNetCore;
using OpenTelemetry.Metrics;

namespace JyotishKalash.Api.Http;

/// <summary>
/// Application Insights through the Microsoft OpenTelemetry Distro (<c>UseMicrosoftOpenTelemetry</c>, Azure Monitor
/// exporter). On only when <c>APPLICATIONINSIGHTS_CONNECTION_STRING</c> is set (App Service; never locally or in tests).
/// Collects incoming requests, outgoing HTTP calls (VedAstro, Razorpay, Firebase, the text service), SQL, exceptions,
/// standard metrics and our <see cref="AppMetrics"/> counters. Application logs stay in the console/App Service log
/// stream; only telemetry that alerts use is sent, which keeps ingestion inside the free allowance.
/// </summary>
public static class Telemetry
{
    public const string ConnectionStringSetting = "APPLICATIONINSIGHTS_CONNECTION_STRING";

    public static bool IsEnabled(IConfiguration configuration) =>
        !string.IsNullOrWhiteSpace(configuration[ConnectionStringSetting]);

    public static IServiceCollection AddTelemetry(this IServiceCollection services, IConfiguration configuration)
    {
        if (!IsEnabled(configuration))
        {
            return services;
        }

        services.AddOpenTelemetry()
            .UseMicrosoftOpenTelemetry(options =>
            {
                options.Exporters = ExportTarget.AzureMonitor;
                options.AzureMonitor.ConnectionString = configuration[ConnectionStringSetting];
                options.Instrumentation.EnableLogging = false;
            });
        services.ConfigureOpenTelemetryMeterProvider(metrics => metrics.AddMeter(AppMetrics.MeterName));

        services.Configure<AspNetCoreTraceInstrumentationOptions>(options =>
        {
            options.RecordException = true;

            // DELETE /me/devices/{token} carries an FCM token in the path: never send it.
            options.EnrichWithHttpRequest = (activity, request) =>
                activity.SetTag("url.path", LogPaths.Redact(request.Path));

            // Health probes every minute are noise.
            options.Filter = context => !context.Request.Path.StartsWithSegments($"/{ApiRoutes.V1}/health", StringComparison.OrdinalIgnoreCase);
        });
        return services;
    }
}
