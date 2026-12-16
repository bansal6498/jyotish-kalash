namespace JyotishKalash.Api.Http;

/// <summary>
/// Headers for every response. The API serves JSON only, so nothing may sniff it into HTML, frame it or get our URLs as
/// a referrer. (HSTS is added by <c>UseHsts</c> outside Development.)
/// </summary>
public sealed class SecurityHeadersMiddleware(RequestDelegate next)
{
    public Task InvokeAsync(HttpContext context)
    {
        ArgumentNullException.ThrowIfNull(context);

        var headers = context.Response.Headers;
        headers.XContentTypeOptions = "nosniff";
        headers.XFrameOptions = "DENY";
        headers["Referrer-Policy"] = "no-referrer";
        headers.ContentSecurityPolicy = "frame-ancestors 'none'";
        return next(context);
    }
}
