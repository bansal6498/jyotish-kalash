using System.Text.Json;

namespace JyotishKalash.Application.Payments;

/// <summary>Reads Razorpay payment and refund entities (API responses and webhook payloads share the shape).</summary>
public static class RazorpayEntities
{
    public static RazorpayPayment ParsePayment(JsonElement e) => new(
        e.GetProperty("id").GetString()!,
        String(e, "order_id"),
        e.GetProperty("amount").GetInt64(),
        e.GetProperty("status").GetString()!,
        String(e, "method"),
        e.TryGetProperty("captured", out var c) && c.ValueKind == JsonValueKind.True,
        String(e, "error_code"),
        String(e, "error_description"),
        e.TryGetProperty("created_at", out var t) && t.ValueKind == JsonValueKind.Number
            ? DateTimeOffset.FromUnixTimeSeconds(t.GetInt64())
            : DateTimeOffset.MinValue);

    public static RazorpayRefund ParseRefund(JsonElement e) => new(
        e.GetProperty("id").GetString()!,
        e.GetProperty("payment_id").GetString()!,
        e.GetProperty("amount").GetInt64(),
        e.GetProperty("status").GetString()!,
        String(e, "receipt"));

    private static string? String(JsonElement e, string name) =>
        e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
}
