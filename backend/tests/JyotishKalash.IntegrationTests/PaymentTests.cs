using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using JyotishKalash.Api.Controllers;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Application.Payments;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace JyotishKalash.IntegrationTests;

/// <summary>
/// Payments end to end against SQL Server with a fake Razorpay. Each test takes its own slot (day 14 or day 2 from
/// today, IST; consultation tests use days 3–13) so tests never take each other's slots.
/// </summary>
public sealed class PaymentTests(ApiFactory factory)
{
    private static readonly TimeZoneInfo Ist = TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata");

    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;

    private static DateOnly TodayIst => DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, Ist).DateTime);

    private async Task<HttpClient> UserAsync()
    {
        var client = factory.CreateClient();
        var login = await client.LoginUserAsync(TestClient.UniquePhone(), _ct);
        return client.WithToken(login.Tokens.AccessToken);
    }

    private async Task<HttpClient> AdminAsync(string email, string password)
    {
        var client = factory.CreateClient();
        var login = await client.LoginAdminAsync(email, password, _ct);
        return client.WithToken(login.Tokens.AccessToken);
    }

    /// <summary>Holds the <paramref name="slot"/>-th free video slot of the day.</summary>
    private async Task<MyBookingDto> HoldAsync(HttpClient client, int days, int slot)
    {
        var catalog = await client.GetFromJsonAsync<ConsultationCatalogDto>("/api/v1/consultations/types", TestClient.Json, _ct);
        var type = catalog!.Types.First(t => t.Mode == ConsultationMode.Video);
        var day = TodayIst.AddDays(days);
        var slots = await client.GetFromJsonAsync<List<SlotDayDto>>($"/api/v1/consultations/slots?typeId={type.Id}&from={day:yyyy-MM-dd}&to={day:yyyy-MM-dd}", TestClient.Json, _ct);
        var start = slots!.Single().Slots[slot].StartAt;
        var response = await client.PostAsJsonAsync("/api/v1/consultations/bookings", new CreateBookingRequest(type.Id, start, null, null), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<MyBookingDto>(TestClient.Json, _ct))!;
    }

    private async Task<CheckoutDto> CheckoutAsync(HttpClient client, Guid bookingId)
    {
        var response = await client.PostAsJsonAsync("/api/v1/payments", new CreatePaymentRequest(PaymentPurposeType.Consultation, bookingId), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<CheckoutDto>(TestClient.Json, _ct))!;
    }

    private static string Sign(string orderId, string paymentId) =>
        RazorpaySignature.Compute(Encoding.UTF8.GetBytes($"{orderId}|{paymentId}"), ApiFactory.RazorpayKeySecret);

    private Task<HttpResponseMessage> VerifyAsync(HttpClient client, string orderId, string paymentId, string signature) =>
        client.PostAsJsonAsync("/api/v1/payments/verify", new VerifyPaymentRequest(orderId, paymentId, signature), TestClient.Json, _ct);

    private Task<MyBookingDto?> BookingAsync(HttpClient client, Guid id) =>
        client.GetFromJsonAsync<MyBookingDto>($"/api/v1/me/consultations/{id}", TestClient.Json, _ct);

    private async Task<HttpResponseMessage> WebhookAsync(string json, string? eventId, string? secret = null)
    {
        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/webhooks/razorpay")
        {
            Content = new StringContent(json, Encoding.UTF8, "application/json"),
        };
        request.Headers.Add("X-Razorpay-Signature", RazorpaySignature.Compute(Encoding.UTF8.GetBytes(json), secret ?? ApiFactory.RazorpayWebhookSecret));
        if (eventId is not null)
        {
            request.Headers.Add("x-razorpay-event-id", eventId);
        }

        return await client.SendAsync(request, _ct);
    }

    private static string CapturedEvent(RazorpayPayment p) => JsonSerializer.Serialize(new
    {
        entity = "event",
        account_id = "acc_I",
        @event = "payment.captured",
        contains = (string[])["payment"],
        payload = new { payment = new { entity = new { id = p.Id, entity = "payment", amount = p.Amount, currency = "INR", status = "captured", order_id = p.OrderId, method = p.Method, captured = true, created_at = 1765000000 } } },
        created_at = 1765000000,
    });

    private async Task<T> InDbAsync<T>(Func<AppDbContext, Task<T>> query)
    {
        using var scope = factory.Services.CreateScope();
        return await query(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    [Fact]
    public async Task Book_pay_and_verify_confirms_the_booking()
    {
        using var client = await UserAsync();
        var booking = await HoldAsync(client, 14, 0);
        Assert.Equal(BookingStatus.PendingPayment, booking.Status);

        var checkoutResponse = await client.PostAsJsonAsync("/api/v1/payments", new CreatePaymentRequest(PaymentPurposeType.Consultation, booking.Id), TestClient.Json, _ct);
        var raw = await checkoutResponse.Content.ReadAsStringAsync(_ct);
        Assert.DoesNotContain(ApiFactory.RazorpayKeySecret, raw, StringComparison.Ordinal);
        Assert.DoesNotContain(ApiFactory.RazorpayWebhookSecret, raw, StringComparison.Ordinal);
        var checkout = JsonSerializer.Deserialize<CheckoutDto>(raw, TestClient.Json)!;
        Assert.Equal(ApiFactory.RazorpayKeyId, checkout.KeyId);
        Assert.Equal(booking.PricePaise, checkout.AmountPaise);

        var attempt = factory.Razorpay.Capture(checkout.OrderId, checkout.AmountPaise);
        var verify = await VerifyAsync(client, checkout.OrderId, attempt.Id, Sign(checkout.OrderId, attempt.Id));
        Assert.Equal(HttpStatusCode.OK, verify.StatusCode);
        var paid = await verify.Content.ReadFromJsonAsync<MyPaymentDetailDto>(TestClient.Json, _ct);
        Assert.Equal(PaymentStatus.Captured, paid!.Payment.Status);
        Assert.Matches(@"^JK/\d{4}-\d{2}/\d{6}$", paid.Payment.InvoiceNumber!);

        var confirmed = await BookingAsync(client, booking.Id);
        Assert.Equal(BookingStatus.Confirmed, confirmed!.Status);
        Assert.Equal(PaymentStatus.Captured, confirmed.Payment!.Status);

        var history = await client.GetFromJsonAsync<PagedResult<MyPaymentDto>>("/api/v1/me/payments", TestClient.Json, _ct);
        Assert.Equal(checkout.PaymentId, Assert.Single(history!.Items).Id);
    }

    [Fact]
    public async Task Faking_success_without_a_valid_signature_does_not_confirm()
    {
        using var client = await UserAsync();
        var booking = await HoldAsync(client, 14, 1);
        var checkout = await CheckoutAsync(client, booking.Id);
        var attempt = factory.Razorpay.Capture(checkout.OrderId, checkout.AmountPaise);

        var forged = await VerifyAsync(client, checkout.OrderId, attempt.Id, new string('a', 64));
        var problem = await forged.ReadProblemAsync(HttpStatusCode.BadRequest, _ct);
        Assert.Equal("payment.invalid_signature", problem.GetProperty("code").GetString());

        // Someone else's valid signature does not work on my session either.
        using var other = await UserAsync();
        var notMine = await VerifyAsync(other, checkout.OrderId, attempt.Id, Sign(checkout.OrderId, attempt.Id));
        Assert.Equal(HttpStatusCode.NotFound, notMine.StatusCode);

        Assert.Equal(BookingStatus.PendingPayment, (await BookingAsync(client, booking.Id))!.Status);
    }

    [Fact]
    public async Task Replayed_webhooks_are_processed_once()
    {
        using var client = await UserAsync();
        var booking = await HoldAsync(client, 14, 2);
        var checkout = await CheckoutAsync(client, booking.Id);
        var attempt = factory.Razorpay.Capture(checkout.OrderId, checkout.AmountPaise);
        var json = CapturedEvent(attempt);
        var eventId = "evt_" + Guid.NewGuid().ToString("N");

        var first = await WebhookAsync(json, eventId);
        var replay = await WebhookAsync(json, eventId);

        Assert.True((await first.Content.ReadFromJsonAsync<WebhookAck>(TestClient.Json, _ct))!.Processed);
        Assert.Equal(HttpStatusCode.OK, replay.StatusCode);
        Assert.False((await replay.Content.ReadFromJsonAsync<WebhookAck>(TestClient.Json, _ct))!.Processed);
        Assert.Equal(BookingStatus.Confirmed, (await BookingAsync(client, booking.Id))!.Status);
        Assert.Equal(1, await InDbAsync(db => db.WebhookEvents.CountAsync(e => e.EventId == eventId, _ct)));
        Assert.Equal(1, await InDbAsync(db => db.AuditLogs.CountAsync(a => a.Action == "consultation.confirm" && a.EntityId == booking.Id.ToString(), _ct)));
    }

    [Fact]
    public async Task Webhooks_with_a_bad_signature_are_refused()
    {
        var response = await WebhookAsync("""{"event":"payment.captured","payload":{}}""", "evt_bad_" + Guid.NewGuid().ToString("N"), "wrong-secret");

        var problem = await response.ReadProblemAsync(HttpStatusCode.BadRequest, _ct);
        Assert.Equal("payment.invalid_signature", problem.GetProperty("code").GetString());
    }

    [Fact]
    public async Task Owner_refunds_and_the_refund_webhook_settles_it()
    {
        using var client = await UserAsync();
        var booking = await HoldAsync(client, 2, 0);
        var checkout = await CheckoutAsync(client, booking.Id);
        var attempt = factory.Razorpay.Capture(checkout.OrderId, checkout.AmountPaise);
        (await VerifyAsync(client, checkout.OrderId, attempt.Id, Sign(checkout.OrderId, attempt.Id))).EnsureSuccessStatusCode();

        using var astrologer = await AdminAsync(ApiFactory.AstrologerEmail, ApiFactory.AstrologerPassword);
        var list = await astrologer.GetFromJsonAsync<PagedResult<AdminPaymentListItem>>($"/api/v1/admin/payments?search={attempt.Id}", TestClient.Json, _ct);
        Assert.Equal(booking.BookingNumber, Assert.Single(list!.Items).PurposeReference);
        var forbidden = await astrologer.PostAsJsonAsync($"/api/v1/admin/payments/{checkout.PaymentId}/refunds", new CreateRefundRequest(500_00, "x"), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Forbidden, forbidden.StatusCode);

        using var owner = await AdminAsync(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword);
        var response = await owner.PostAsJsonAsync($"/api/v1/admin/payments/{checkout.PaymentId}/refunds", new CreateRefundRequest(500_00, "Late start"), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var detail = await response.Content.ReadFromJsonAsync<AdminPaymentDetail>(TestClient.Json, _ct);
        var refund = Assert.Single(detail!.Refunds);
        Assert.Equal("Owner", refund.InitiatedBy);
        Assert.Equal(1, await InDbAsync(db => db.AuditLogs.CountAsync(a => a.Action == "payment.refund" && a.EntityId == checkout.PaymentId.ToString(), _ct)));

        var refundEvent = JsonSerializer.Serialize(new
        {
            entity = "event",
            @event = "refund.processed",
            contains = (string[])["refund"],
            payload = new { refund = new { entity = new { id = refund.RazorpayRefundId, entity = "refund", amount = 500_00, payment_id = attempt.Id, status = "processed", receipt = refund.Id.ToString("N") } } },
            created_at = 1765000000,
        });
        (await WebhookAsync(refundEvent, "evt_" + Guid.NewGuid().ToString("N"))).EnsureSuccessStatusCode();

        var after = await owner.GetFromJsonAsync<AdminPaymentDetail>($"/api/v1/admin/payments/{checkout.PaymentId}", TestClient.Json, _ct);
        Assert.Equal(PaymentStatus.PartiallyRefunded, after!.Payment.Status);
        Assert.Equal(1600_00, after.RefundablePaise);

        var summary = await owner.GetFromJsonAsync<PaymentSummaryDto>("/api/v1/admin/payments/summary", TestClient.Json, _ct);
        Assert.True(summary!.Today.CapturedPaise >= 2100_00);
    }

    [Fact]
    public async Task User_cancel_of_a_paid_booking_refunds_in_full()
    {
        using var client = await UserAsync();
        var booking = await HoldAsync(client, 14, 3);
        var checkout = await CheckoutAsync(client, booking.Id);
        var attempt = factory.Razorpay.Capture(checkout.OrderId, checkout.AmountPaise);
        (await VerifyAsync(client, checkout.OrderId, attempt.Id, Sign(checkout.OrderId, attempt.Id))).EnsureSuccessStatusCode();

        var response = await client.PostAsJsonAsync($"/api/v1/me/consultations/{booking.Id}/cancel", new CancelBookingRequest("Plans changed"), TestClient.Json, _ct);
        var cancelled = await response.Content.ReadFromJsonAsync<MyBookingDto>(TestClient.Json, _ct);

        Assert.Equal(BookingStatus.Cancelled, cancelled!.Status);
        Assert.Equal(PaymentStatus.Refunded, cancelled.Payment!.Status);
        Assert.Equal(booking.PricePaise, cancelled.Payment.RefundedPaise);
    }
}
