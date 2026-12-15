using JyotishKalash.Application.Common;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Http;

/// <summary>Maps exceptions to RFC 7807 problem details. Unexpected errors become a generic 500 (details are only logged).</summary>
public sealed partial class ExceptionHandler(IProblemDetailsService problemDetails, ILogger<ExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(httpContext);

        ProblemDetails problem;
        if (exception is AppException app)
        {
            problem = new ProblemDetails { Status = app.StatusCode, Title = app.Title, Detail = app.Detail };
            problem.Extensions["code"] = app.Code;
            foreach (var (key, value) in app.Extensions)
            {
                problem.Extensions[key] = value;
            }
        }
        else if (exception is BadHttpRequestException badRequest)
        {
            // e.g. a request body over the endpoint's size limit (413).
            problem = new ProblemDetails
            {
                Status = badRequest.StatusCode,
                Title = badRequest.StatusCode == StatusCodes.Status413PayloadTooLarge ? "The request is too large." : "The request is invalid.",
            };
            problem.Extensions["code"] = badRequest.StatusCode == StatusCodes.Status413PayloadTooLarge ? "request.too_large" : "request.invalid";
        }
        else if (exception is InvalidDataException && httpContext.Request.HasFormContentType)
        {
            // Multipart body over RequestFormLimits.
            problem = new ProblemDetails { Status = StatusCodes.Status413PayloadTooLarge, Title = "The request is too large." };
            problem.Extensions["code"] = "request.too_large";
        }
        else if (exception is OperationCanceledException && httpContext.RequestAborted.IsCancellationRequested)
        {
            // Client went away; nothing useful to send.
            httpContext.Response.StatusCode = 499;
            return true;
        }
        else
        {
            LogUnhandled(exception, httpContext.Request.Method, LogPaths.Redact(httpContext.Request.Path));
            System.Diagnostics.Activity.Current?.AddException(exception); // shows in Application Insights "Failures"
            problem = new ProblemDetails
            {
                Status = StatusCodes.Status500InternalServerError,
                Title = "An unexpected error occurred.",
            };
            problem.Extensions["code"] = "server_error";
        }

        httpContext.Response.StatusCode = problem.Status ?? StatusCodes.Status500InternalServerError;
        return await problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            ProblemDetails = problem,
            Exception = exception,
        });
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "Unhandled exception for {Method} {Path}")]
    private partial void LogUnhandled(Exception exception, string method, string path);
}
