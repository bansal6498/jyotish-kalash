namespace JyotishKalash.Application.Common;

/// <summary>An expected failure that maps to an RFC 7807 problem response.</summary>
public class AppException(int statusCode, string code, string title, string? detail = null) : Exception(detail ?? title)
{
    public int StatusCode { get; } = statusCode;

    /// <summary>Stable machine-readable error code, e.g. <c>auth.invalid_token</c>.</summary>
    public string Code { get; } = code;

    public string Title { get; } = title;

    public string? Detail { get; } = detail;

    /// <summary>Extra members written into the problem response (camelCase JSON), e.g. the items that block an action.</summary>
    public IDictionary<string, object?> Extensions { get; } = new Dictionary<string, object?>(StringComparer.Ordinal);
}

public sealed class NotFoundException(string entity)
    : AppException(404, "not_found", $"{entity} not found.");

public sealed class UnauthorizedException(string code, string title)
    : AppException(401, code, title);

public sealed class ForbiddenException(string code, string title)
    : AppException(403, code, title);

public sealed class ConflictException(string code, string title, string? detail = null)
    : AppException(409, code, title, detail);
