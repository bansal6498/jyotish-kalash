using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using JyotishKalash.Application.Horoscopes;
using Microsoft.Extensions.Options;
using Polly.CircuitBreaker;
using Polly.Timeout;

namespace JyotishKalash.Infrastructure.ContentGeneration;

/// <summary>
/// <see cref="ITextGenerator"/> for HTTP services that accept the common chat-completions request
/// (<c>model</c>, <c>messages</c>, <c>response_format</c>) and answer with <c>choices[0].message.content</c>. Which
/// service, model and key are pure configuration. Retries and timeouts come from the resilience handler.
/// </summary>
public sealed class ChatCompletionsTextGenerator(HttpClient http, IOptions<ContentGenerationOptions> options) : ITextGenerator
{
    public const string ProviderName = "chat-completions";

    public string Name => $"{ProviderName}:{options.Value.Model}";

    public bool IsLive => true;

    public async Task<TextGenerationResult> GenerateAsync(TextGenerationRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        var o = options.Value;
        var body = new JsonObject
        {
            ["model"] = o.Model,
            ["messages"] = new JsonArray(
                new JsonObject { ["role"] = "system", ["content"] = request.Instructions },
                new JsonObject { ["role"] = "user", ["content"] = request.Input }),
            ["temperature"] = o.Temperature,
            [o.MaxTokensField] = o.MaxOutputTokens,
        };
        if (!string.IsNullOrWhiteSpace(o.ReasoningEffort))
        {
            body["reasoning_effort"] = o.ReasoningEffort;
        }

        switch (o.ResponseFormat)
        {
            case "json_schema":
                body["response_format"] = new JsonObject
                {
                    ["type"] = "json_schema",
                    ["json_schema"] = new JsonObject
                    {
                        ["name"] = request.SchemaName,
                        ["schema"] = JsonNode.Parse(request.JsonSchema),
                        ["strict"] = true,
                    },
                };
                break;
            case "json_object":
                body["response_format"] = new JsonObject { ["type"] = "json_object" };
                break;
        }

        HttpResponseMessage response;
        try
        {
            response = await http.PostAsJsonAsync(o.Path, body, cancellationToken);
        }
        catch (Exception ex) when (ex is HttpRequestException or TimeoutRejectedException or BrokenCircuitException
                                       or TaskCanceledException && !cancellationToken.IsCancellationRequested)
        {
            throw new TextGenerationException($"Text generator call failed: {ex.GetType().Name}.", ex);
        }

        using (response)
        {
            if (!response.IsSuccessStatusCode)
            {
                throw new TextGenerationException($"Text generator returned HTTP {(int)response.StatusCode}.");
            }

            try
            {
                var json = await response.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
                var choice = json.GetProperty("choices")[0];
                var content = choice.GetProperty("message").GetProperty("content").GetString();
                if (choice.TryGetProperty("finish_reason", out var finish) && finish.GetString() == "length")
                {
                    throw new TextGenerationException("Text generator stopped at the output limit.");
                }

                return string.IsNullOrWhiteSpace(content)
                    ? throw new TextGenerationException("Text generator returned no text.")
                    : new TextGenerationResult(content, UsageReader.Read(json));
            }
            catch (Exception ex) when (ex is JsonException or KeyNotFoundException or InvalidOperationException or IndexOutOfRangeException)
            {
                throw new TextGenerationException("Text generator returned an unexpected response.", ex);
            }
        }
    }
}

/// <summary>Reads the optional <c>usage</c> object (<c>prompt_tokens</c>, <c>completion_tokens</c>,
/// <c>completion_tokens_details.reasoning_tokens</c>); null when the service sends none.</summary>
file static class UsageReader
{
    public static TokenUsage? Read(JsonElement response)
    {
        if (!response.TryGetProperty("usage", out var usage) || usage.ValueKind != JsonValueKind.Object)
        {
            return null;
        }

        int? reasoning = usage.TryGetProperty("completion_tokens_details", out var details) && details.ValueKind == JsonValueKind.Object
            ? Int(details, "reasoning_tokens")
            : null;
        return new TokenUsage(Int(usage, "prompt_tokens") ?? 0, Int(usage, "completion_tokens") ?? 0, reasoning);
    }

    private static int? Int(JsonElement e, string name) =>
        e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var i) ? i : null;
}

/// <summary>Used when <c>ContentGeneration:Provider</c> is <c>none</c>: nothing can be generated.</summary>
public sealed class UnconfiguredTextGenerator : ITextGenerator
{
    public string Name => "none";

    public bool IsLive => false;

    public Task<TextGenerationResult> GenerateAsync(TextGenerationRequest request, CancellationToken cancellationToken) =>
        throw new TextGenerationException("No text generator is configured (ContentGeneration:Provider).");
}
