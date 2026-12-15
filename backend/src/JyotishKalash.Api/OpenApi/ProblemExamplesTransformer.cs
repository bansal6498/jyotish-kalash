using System.Text.Json.Nodes;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;

namespace JyotishKalash.Api.OpenApi;

/// <summary>
/// Examples for problem responses with extra members the apps read. Matched by the response description, which starts
/// with the error code in backticks (as written in the controllers' <c>&lt;response&gt;</c> docs).
/// </summary>
public sealed class ProblemExamplesTransformer : IOpenApiOperationTransformer
{
    private static readonly Dictionary<string, Func<JsonObject>> ByCode = new(StringComparer.Ordinal)
    {
        ["account.open_items"] = () => new JsonObject
        {
            ["type"] = "https://tools.ietf.org/html/rfc9110#section-15.5.10",
            ["title"] = "Your account has bookings or orders in progress.",
            ["status"] = 409,
            ["detail"] = "Wait until they are completed, or cancel them, then delete your account. Contact support for help.",
            ["code"] = "account.open_items",
            ["items"] = new JsonArray(
                new JsonObject { ["type"] = "consultation", ["id"] = "0193a8f2-6d2f-7c4b-8e5f-3a7b9c2d4e6f", ["number"] = "C-7K3M9Q" },
                new JsonObject { ["type"] = "shopOrder", ["id"] = "0193a8f2-7e30-7d5c-9f60-4b8c0d3e5f70", ["number"] = "JK-O-2001" }),
        },
    };

    public Task TransformAsync(OpenApiOperation operation, OpenApiOperationTransformerContext context, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(operation);
        if (operation.Responses is null)
        {
            return Task.CompletedTask;
        }

        foreach (var response in operation.Responses.Values)
        {
            var description = response.Description ?? string.Empty;
            foreach (var (code, example) in ByCode)
            {
                if (description.StartsWith($"`{code}`", StringComparison.Ordinal)
                    && response.Content is not null
                    && response.Content.TryGetValue("application/problem+json", out var media))
                {
                    media.Example = example();
                }
            }
        }

        return Task.CompletedTask;
    }
}
