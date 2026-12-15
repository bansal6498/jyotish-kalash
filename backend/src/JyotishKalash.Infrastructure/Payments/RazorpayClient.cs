using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using JyotishKalash.Application.Payments;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Infrastructure.Payments;

/// <summary>
/// Razorpay REST API v1 with HTTP Basic auth (key id : key secret). Endpoints as documented (read 2026-12-09):
/// <c>POST /orders</c>, <c>GET /orders/{id}/payments</c>, <c>POST /payments/{id}/refund</c>, <c>GET /refunds/{id}</c>.
/// Errors come back as <c>{"error":{"code","description",…}}</c>.
/// </summary>
public sealed class RazorpayClient : IRazorpayClient
{
    private readonly HttpClient _http;

    public RazorpayClient(HttpClient http, IOptions<PaymentOptions> options)
    {
        ArgumentNullException.ThrowIfNull(http);
        ArgumentNullException.ThrowIfNull(options);

        _http = http;
        var o = options.Value;
        if (o.IsConfigured)
        {
            var credentials = Convert.ToBase64String(Encoding.UTF8.GetBytes($"{o.KeyId}:{o.KeySecret}"));
            _http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Basic", credentials);
        }
    }

    public async Task<RazorpayOrder> CreateOrderAsync(long amountPaise, string currency, string receipt, IReadOnlyDictionary<string, string> notes, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "orders")
        {
            Content = JsonContent.Create(new { amount = amountPaise, currency, receipt, notes }),
        };
        using var doc = await SendAsync(request, cancellationToken);
        var e = doc.RootElement;
        return new RazorpayOrder(e.GetProperty("id").GetString()!, e.GetProperty("amount").GetInt64(), e.GetProperty("currency").GetString()!, e.GetProperty("status").GetString()!);
    }

    public async Task<IReadOnlyList<RazorpayPayment>> GetOrderPaymentsAsync(string orderId, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, $"orders/{Uri.EscapeDataString(orderId)}/payments");
        using var doc = await SendAsync(request, cancellationToken);
        return doc.RootElement.GetProperty("items").EnumerateArray().Select(RazorpayEntities.ParsePayment).ToList();
    }

    public async Task<RazorpayRefund> CreateRefundAsync(
        string paymentId, long amountPaise, string receipt, string idempotencyKey, IReadOnlyDictionary<string, string> notes, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, $"payments/{Uri.EscapeDataString(paymentId)}/refund")
        {
            Content = JsonContent.Create(new { amount = amountPaise, speed = "normal", receipt, notes }),
        };
        request.Headers.Add("X-Refund-Idempotency", idempotencyKey);
        using var doc = await SendAsync(request, cancellationToken);
        return RazorpayEntities.ParseRefund(doc.RootElement);
    }

    public async Task<RazorpayRefund> GetRefundAsync(string refundId, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, $"refunds/{Uri.EscapeDataString(refundId)}");
        using var doc = await SendAsync(request, cancellationToken);
        return RazorpayEntities.ParseRefund(doc.RootElement);
    }

    private async Task<JsonDocument> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        HttpResponseMessage response;
        try
        {
            response = await _http.SendAsync(request, cancellationToken);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException && !cancellationToken.IsCancellationRequested)
        {
            throw new RazorpayException("Razorpay could not be reached.", inner: ex);
        }

        using (response)
        {
            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                string? code = null;
                var description = $"Razorpay returned HTTP {(int)response.StatusCode}.";
                try
                {
                    using var error = JsonDocument.Parse(body);
                    if (error.RootElement.TryGetProperty("error", out var e))
                    {
                        code = e.TryGetProperty("code", out var c) ? c.GetString() : null;
                        description = e.TryGetProperty("description", out var d) && d.GetString() is { Length: > 0 } text ? text : description;
                    }
                }
                catch (JsonException)
                {
                    // Not JSON (e.g. a gateway page); keep the generic message.
                }

                throw new RazorpayException(description, (int)response.StatusCode, code);
            }

            try
            {
                return JsonDocument.Parse(body);
            }
            catch (JsonException ex)
            {
                throw new RazorpayException("Razorpay returned an unreadable response.", (int)response.StatusCode, inner: ex);
            }
        }
    }
}
