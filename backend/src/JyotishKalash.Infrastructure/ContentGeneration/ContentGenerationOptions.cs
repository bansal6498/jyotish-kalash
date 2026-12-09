using System.ComponentModel.DataAnnotations;

namespace JyotishKalash.Infrastructure.ContentGeneration;

/// <summary>
/// Text generator settings (<c>ContentGeneration</c> section). The key comes from user-secrets / Key Vault, never from
/// committed config.
/// </summary>
public class ContentGenerationOptions
{
    public const string SectionName = "ContentGeneration";

    /// <summary>
    /// <c>none</c> (default: nothing is generated), <c>offline</c> (local templates, never published) or
    /// <c>chat-completions</c> (any HTTP service that speaks the widely used chat-completions JSON format).
    /// </summary>
    [Required]
    public string Provider { get; set; } = "none";

    /// <summary>Service base URL, e.g. <c>https://api.example.com/v1/</c>.</summary>
    public string BaseUrl { get; set; } = string.Empty;

    /// <summary>Path of the chat-completions endpoint under <see cref="BaseUrl"/>.</summary>
    public string Path { get; set; } = "chat/completions";

    /// <summary>Model id the service expects.</summary>
    public string Model { get; set; } = string.Empty;

    /// <summary>Secret key (user-secrets / Key Vault only).</summary>
    public string ApiKey { get; set; } = string.Empty;

    /// <summary>Header that carries the key.</summary>
    public string AuthHeader { get; set; } = "Authorization";

    /// <summary>Scheme before the key in <see cref="AuthHeader"/> (e.g. <c>Bearer</c>); empty = the bare key.</summary>
    public string AuthScheme { get; set; } = "Bearer";

    /// <summary><c>json_schema</c> (strict schema), <c>json_object</c> (any JSON object) or <c>none</c>.</summary>
    public string ResponseFormat { get; set; } = "json_object";

    /// <summary>Name of the output-length field the service expects (<c>max_tokens</c> or <c>max_completion_tokens</c>).</summary>
    public string MaxTokensField { get; set; } = "max_tokens";

    [Range(256, 32_000)]
    public int MaxOutputTokens { get; set; } = 3000;

    /// <summary>
    /// Optional <c>reasoning_effort</c> sent to services with "thinking" models (e.g. <c>minimal</c>, <c>low</c>); empty =
    /// not sent. Thinking tokens count against <see cref="MaxOutputTokens"/> on those services, so keep it low.
    /// </summary>
    public string ReasoningEffort { get; set; } = string.Empty;

    [Range(0.0, 2.0)]
    public double Temperature { get; set; } = 0.8;

    /// <summary>Timeout per attempt.</summary>
    [Range(5, 600)]
    public int TimeoutSeconds { get; set; } = 120;

    /// <summary>Retries after the first attempt on HTTP 429/5xx and timeouts (exponential backoff with jitter).</summary>
    [Range(0, 5)]
    public int MaxRetries { get; set; } = 2;
}
