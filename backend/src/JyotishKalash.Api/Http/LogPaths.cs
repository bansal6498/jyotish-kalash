namespace JyotishKalash.Api.Http;

/// <summary>Request paths for logs. <c>DELETE /me/devices/{token}</c> carries an FCM token, which must never be logged.</summary>
public static class LogPaths
{
    private const string DevicesPrefix = $"/{ApiRoutes.V1}/me/devices/";

    public static string Redact(PathString path)
    {
        var value = path.Value ?? string.Empty;
        return value.StartsWith(DevicesPrefix, StringComparison.OrdinalIgnoreCase) ? DevicesPrefix + "{token}" : value;
    }
}

/// <summary>
/// ASP.NET Core adds the raw <c>RequestPath</c> to every log line written during a request. This swaps it for the
/// redacted path so an FCM token in <c>DELETE /me/devices/{token}</c> never reaches the logs.
/// </summary>
public sealed class RequestPathRedactionEnricher : Serilog.Core.ILogEventEnricher
{
    public void Enrich(Serilog.Events.LogEvent logEvent, Serilog.Core.ILogEventPropertyFactory propertyFactory)
    {
        if (logEvent.Properties.TryGetValue("RequestPath", out var value)
            && value is Serilog.Events.ScalarValue { Value: string path })
        {
            var safe = LogPaths.Redact(new PathString(path));
            if (!string.Equals(safe, path, StringComparison.Ordinal))
            {
                logEvent.AddOrUpdateProperty(propertyFactory.CreateProperty("RequestPath", safe));
            }
        }
    }
}
