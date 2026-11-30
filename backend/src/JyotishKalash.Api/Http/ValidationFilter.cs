using System.Text.Json;
using FluentValidation;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Mvc.Infrastructure;
using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace JyotishKalash.Api.Http;

/// <summary>
/// Runs the FluentValidation validator for every action argument that has one and returns
/// a 400 validation problem (field errors keyed by camelCase JSON path) when any fail.
/// </summary>
public sealed class ValidationFilter(IServiceProvider services, ProblemDetailsFactory problemDetailsFactory) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);

        var errors = new ModelStateDictionary();
        foreach (var argument in context.ActionArguments.Values)
        {
            if (argument is null)
            {
                continue;
            }

            var validatorType = typeof(IValidator<>).MakeGenericType(argument.GetType());
            if (services.GetService(validatorType) is not IValidator validator)
            {
                continue;
            }

            var result = await validator.ValidateAsync(new ValidationContext<object>(argument), context.HttpContext.RequestAborted);
            foreach (var failure in result.Errors)
            {
                errors.AddModelError(ToCamelPath(failure.PropertyName), failure.ErrorMessage);
            }
        }

        if (errors.ErrorCount > 0)
        {
            // The shared factory adds type, traceId and correlationId like every other problem response.
            var problem = problemDetailsFactory.CreateValidationProblemDetails(context.HttpContext, errors, StatusCodes.Status400BadRequest);
            problem.Extensions["code"] = "validation_failed";
            context.Result = new BadRequestObjectResult(problem) { ContentTypes = { "application/problem+json" } };
            return;
        }

        await next();
    }

    private static string ToCamelPath(string propertyName) =>
        string.Join('.', propertyName.Split('.').Select(JsonNamingPolicy.CamelCase.ConvertName));
}
