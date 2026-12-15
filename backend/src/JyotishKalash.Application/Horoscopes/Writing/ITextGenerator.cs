namespace JyotishKalash.Application.Horoscopes;

/// <summary>A request for one JSON document.</summary>
/// <param name="Instructions">Standing instructions (role, rules, style).</param>
/// <param name="Input">The task and its data.</param>
/// <param name="SchemaName">Short name of the output schema.</param>
/// <param name="JsonSchema">JSON Schema the output must match (adapters that support it pass it on).</param>
/// <param name="Context">Typed data for in-process generators (the offline one reads the fact sheet); never sent anywhere.</param>
public sealed record TextGenerationRequest(
    string Instructions,
    string Input,
    string SchemaName,
    string JsonSchema,
    IReadOnlyDictionary<string, object>? Context = null);

/// <summary>
/// Text generation behind one interface, so the provider can be swapped by configuration
/// (<c>ContentGeneration:Provider</c>, <c>Model</c>, <c>ApiKey</c>, <c>BaseUrl</c>). Implementations live in Infrastructure.
/// </summary>
public interface ITextGenerator
{
    /// <summary>Configured provider id (for logs and the stored generation record).</summary>
    string Name { get; }

    /// <summary>
    /// True when this generator may write horoscopes that are published. The offline template generator and the
    /// "not configured" one are not live: the scheduled job does nothing with them.
    /// </summary>
    bool IsLive { get; }

    /// <summary>Returns the generated text (expected to be one JSON object) and, when the service reports it, the tokens used.</summary>
    /// <exception cref="TextGenerationException">The provider failed, timed out or returned nothing.</exception>
    Task<TextGenerationResult> GenerateAsync(TextGenerationRequest request, CancellationToken cancellationToken);
}

/// <summary>Tokens one call used, as the service reported them.</summary>
/// <param name="InputTokens">Prompt tokens.</param>
/// <param name="OutputTokens">Completion tokens (includes reasoning tokens on services that count them there).</param>
/// <param name="ReasoningTokens">Reasoning ("thinking") tokens, when reported separately.</param>
public sealed record TokenUsage(int InputTokens, int OutputTokens, int? ReasoningTokens = null);

/// <summary>One generated text.</summary>
/// <param name="Text">The answer.</param>
/// <param name="Usage">Tokens used; null when the generator does not report them (offline templates).</param>
public sealed record TextGenerationResult(string Text, TokenUsage? Usage = null);

/// <summary>The text generator failed (HTTP error, timeout, empty answer, not configured).</summary>
public sealed class TextGenerationException(string message, Exception? inner = null) : Exception(message, inner);
