using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Http;

public static class ProblemResults
{
    /// <summary>
    /// A problem response with <c>application/problem+json</c>. Uses <see cref="JsonResult"/> rather than an
    /// <see cref="ObjectResult"/>, because controller-level <c>[Produces("application/json")]</c> rewrites the
    /// content type of object results.
    /// </summary>
    public static JsonResult Json(ProblemDetails problem)
    {
        ArgumentNullException.ThrowIfNull(problem);
        return new JsonResult(problem) { StatusCode = problem.Status, ContentType = "application/problem+json" };
    }
}
