using System.Text.Json;
using JyotishKalash.Application.Payments;

namespace JyotishKalash.UnitTests.Hardening;

public sealed class WebhookPayloadRedactorTests
{
    private const string Captured = """
        {"entity":"event","event":"payment.captured","payload":{"payment":{"entity":{
          "id":"pay_1","order_id":"order_1","amount":51000,"status":"captured","method":"upi","captured":true,
          "email":"ravi@example.com","contact":"+919876543210","vpa":"ravi@okbank",
          "card":{"last4":"1111","name":"Ravi Kumar"},"bank_account":{"ifsc":"HDFC0000001"},
          "upi":{"vpa":"ravi@okbank"},"notes":{"purpose":"pooja"},"created_at":1765000000}}}}
        """;

    [Fact]
    public void Personal_and_instrument_fields_become_null()
    {
        var redacted = WebhookPayloadRedactor.Redact(Captured);

        foreach (var secret in new[] { "ravi@example.com", "9876543210", "ravi@okbank", "1111", "Ravi Kumar", "HDFC0000001" })
        {
            Assert.DoesNotContain(secret, redacted, StringComparison.Ordinal);
        }

        var entity = JsonDocument.Parse(redacted).RootElement.GetProperty("payload").GetProperty("payment").GetProperty("entity");
        Assert.Equal(JsonValueKind.Null, entity.GetProperty("contact").ValueKind);
        Assert.Equal(JsonValueKind.Null, entity.GetProperty("card").ValueKind);
    }

    [Fact]
    public void What_the_handlers_read_is_kept()
    {
        var entity = JsonDocument.Parse(WebhookPayloadRedactor.Redact(Captured)).RootElement
            .GetProperty("payload").GetProperty("payment").GetProperty("entity");

        var payment = RazorpayEntities.ParsePayment(entity);
        Assert.Equal("pay_1", payment.Id);
        Assert.Equal("order_1", payment.OrderId);
        Assert.Equal(51000, payment.Amount);
        Assert.Equal("upi", payment.Method);
        Assert.True(payment.Captured);
        Assert.Equal("pooja", entity.GetProperty("notes").GetProperty("purpose").GetString());
    }

    [Theory]
    [InlineData("not json")]
    [InlineData("")]
    public void Text_that_is_not_json_is_returned_unchanged(string body) =>
        Assert.Equal(body, WebhookPayloadRedactor.Redact(body));
}
