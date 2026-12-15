using System.ComponentModel.DataAnnotations;
using System.Net.Http.Json;
using System.Text.Json;
using JyotishKalash.Application.Astrology;
using Microsoft.Extensions.Options;
using Polly.CircuitBreaker;
using Polly.Timeout;

namespace JyotishKalash.Infrastructure.Astrology;

/// <summary>VedAstro settings (<c>VedAstro</c> section). The API key comes from user-secrets / Key Vault.</summary>
public sealed class VedAstroOptions
{
    public const string SectionName = "VedAstro";

    [Required]
    [Url]
    public string BaseUrl { get; set; } = "https://vedastro.zaishi.net/api/";

    /// <summary>Subscriber key, sent as <c>x-api-key</c>. Empty = free tier (5 calls/min; too few for a Kundli).</summary>
    public string ApiKey { get; set; } = string.Empty;

    /// <summary>Timeout per attempt.</summary>
    [Range(1, 60)]
    public int TimeoutSeconds { get; set; } = 10;

    /// <summary>Retries after the first attempt (exponential backoff with jitter).</summary>
    [Range(0, 5)]
    public int MaxRetries { get; set; } = 2;

    /// <summary>Free tier limit (calls per minute) used when no key and no explicit limit are set.</summary>
    public const int FreeTierPerMinute = 5;

    /// <summary>
    /// Calls per minute this API may make (all features share it). Empty = 5 without a key, unlimited with one.
    /// Set it to the plan's limit when the key has one.
    /// </summary>
    [Range(1, 100_000)]
    public int? RequestsPerMinute { get; set; }
}

/// <summary>Typed HttpClient for <c>POST /Calculate/{Method}</c>. Retry, timeout and circuit breaker come from the resilience handler.</summary>
public sealed class VedAstroClient(HttpClient http)
{
    // PascalCase names as in VedAstro's docs; "+05:30" sent as is rather than \u002B.
    private static readonly JsonSerializerOptions BodyOptions = new()
    {
        PropertyNamingPolicy = null,
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    /// <summary>Calls a calculator and returns <c>Payload.{method}</c> (cloned, safe to keep).</summary>
    /// <exception cref="AstrologyProviderException">HTTP failure, timeout, open circuit, or Status != Pass.</exception>
    public async Task<JsonElement> CallAsync(string method, object body, CancellationToken cancellationToken)
    {
        HttpResponseMessage response;
        try
        {
            response = await http.PostAsJsonAsync($"Calculate/{method}", body, BodyOptions, cancellationToken);
        }
        catch (Exception ex) when (ex is HttpRequestException or TimeoutRejectedException or BrokenCircuitException
                                       or TaskCanceledException && !cancellationToken.IsCancellationRequested)
        {
            throw Failed(method, $"VedAstro {method} failed: {ex.GetType().Name}.", ex);
        }

        using (response)
        {
            if (!response.IsSuccessStatusCode)
            {
                throw Failed(method, $"VedAstro {method} returned HTTP {(int)response.StatusCode}.");
            }

            JsonDocument document;
            try
            {
                document = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(cancellationToken), cancellationToken: cancellationToken);
            }
            catch (JsonException ex)
            {
                throw Failed(method, $"VedAstro {method} returned invalid JSON.", ex);
            }

            using (document)
            {
                var root = document.RootElement;
                if (!root.TryGetProperty("Status", out var status) || status.GetString() != "Pass")
                {
                    throw Failed(method, $"VedAstro {method} did not pass.");
                }

                var payload = root.GetProperty("Payload");
                return (payload.ValueKind == JsonValueKind.Object && payload.TryGetProperty(method, out var value) ? value : payload).Clone();
            }
        }
    }

    /// <summary>Counts the failure (alerted on in Application Insights) and builds the exception to throw.</summary>
    private static AstrologyProviderException Failed(string method, string message, Exception? inner = null)
    {
        Application.Common.AppMetrics.AstrologyFailures.Add(1, new KeyValuePair<string, object?>("method", method));
        return new AstrologyProviderException(message, inner);
    }
}
