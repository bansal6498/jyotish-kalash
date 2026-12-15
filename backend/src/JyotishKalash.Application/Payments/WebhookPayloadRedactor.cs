using System.Text.Json;
using System.Text.Json.Nodes;

namespace JyotishKalash.Application.Payments;

/// <summary>
/// Removes the payer's personal and payment-instrument details from a Razorpay webhook body before it is stored.
/// The signature is checked over the raw bytes first; the event handlers read only ids, amounts, status, method and
/// error fields (<see cref="RazorpayEntities"/>), so they work the same on the redacted copy.
/// </summary>
public static class WebhookPayloadRedactor
{
    /// <summary>Property names (at any depth) whose values are replaced by null.</summary>
    public static readonly IReadOnlySet<string> RedactedFields = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
    {
        "contact",
        "email",
        "vpa",
        "upi",
        "card",
        "token",
        "bank_account",
        "customer_details",
        "billing_address",
        "shipping_address",
    };

    /// <summary>The redacted JSON, or the original text when it is not a JSON object (it is then refused later anyway).</summary>
    public static string Redact(string json)
    {
        JsonNode? root;
        try
        {
            root = JsonNode.Parse(json);
        }
        catch (JsonException)
        {
            return json;
        }

        if (root is null)
        {
            return json;
        }

        Walk(root);
        return root.ToJsonString();
    }

    private static void Walk(JsonNode node)
    {
        switch (node)
        {
            case JsonObject obj:
                foreach (var name in obj.Select(p => p.Key).ToList())
                {
                    if (RedactedFields.Contains(name))
                    {
                        obj[name] = null;
                    }
                    else if (obj[name] is { } child)
                    {
                        Walk(child);
                    }
                }

                break;
            case JsonArray array:
                foreach (var child in array)
                {
                    if (child is not null)
                    {
                        Walk(child);
                    }
                }

                break;
        }
    }
}
