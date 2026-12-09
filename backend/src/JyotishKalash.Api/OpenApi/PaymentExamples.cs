using System.Text.Json;
using System.Text.Json.Nodes;
using JyotishKalash.Api.Controllers;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Payments;
using JyotishKalash.Domain.Payments;

namespace JyotishKalash.Api.OpenApi;

/// <summary>Swagger examples for the payment endpoints, built from the real DTOs.</summary>
internal static class PaymentExamples
{
    private static readonly TimeSpan Ist = TimeSpan.FromMinutes(330);
    private static readonly Guid Id = Guid.Parse("0193a8f2-5c1e-7b3a-9d4e-2f6a8b1c3d5e");
    private static readonly Guid BookingId = Guid.Parse("0193a8f2-6d2f-7c4b-8e5f-3a7b9c2d4e6f");
    private static readonly DateTimeOffset Created = new(2026, 12, 6, 18, 5, 0, Ist);
    private const string Description = "Video consultation · C-7K3M9Q";
    private const string Invoice = "JK/2026-27/000042";

    private static readonly MyPaymentDto Mine = new(
        Id, PaymentPurposeType.Consultation, BookingId, Description, 2100_00, "INR", PaymentStatus.Captured, "upi", 0, false, Invoice, Created, Created.AddMinutes(1));

    private static readonly MyPaymentDetailDto MineDetail = new(Mine, new ReceiptDto(Invoice, "Jyotish Kalash Pvt Ltd", "12/4 Civil Lines, Kanpur 208001", "09ABCDE1234F1Z5"), []);

    private static readonly AdminPaymentListItem Item = new(
        Id, PaymentPurposeType.Consultation, BookingId, "C-7K3M9Q", Description, Id, "Priya Sharma", "+919876543210",
        2100_00, 1000_00, PaymentStatus.PartiallyRefunded, "upi", "order_NqK2xBz8Yp3f1L", "pay_NqK3aT7sQw2e9M", Invoice, Created, Created.AddMinutes(1));

    private static readonly PaymentTotalsDto Totals = new(4200_00, 1000_00, 3200_00, 2);

    private static readonly Dictionary<Type, Func<object>> Examples = new()
    {
        [typeof(CreatePaymentRequest)] = () => new CreatePaymentRequest(PaymentPurposeType.Consultation, BookingId),
        [typeof(CheckoutDto)] = () => new CheckoutDto(Id, "rzp_test_1DP5mmOlF5G5ag", "order_NqK2xBz8Yp3f1L", 2100_00, "INR", "Jyotish Kalash", Description,
            new CheckoutPrefillDto("Priya Sharma", "priya@example.com", "+919876543210")),
        [typeof(VerifyPaymentRequest)] = () => new VerifyPaymentRequest("order_NqK2xBz8Yp3f1L", "pay_NqK3aT7sQw2e9M",
            "9ef4dffbfd84f1318f6739a3ce19f9d85851857ae648f114332d8401e0949a3d"),
        [typeof(MyPaymentDto)] = () => Mine,
        [typeof(MyPaymentDetailDto)] = () => MineDetail,
        [typeof(PagedResult<MyPaymentDto>)] = () => new PagedResult<MyPaymentDto>([Mine], 1, 20, 1),
        [typeof(AdminPaymentListItem)] = () => Item,
        [typeof(PagedResult<AdminPaymentListItem>)] = () => new PagedResult<AdminPaymentListItem>([Item], 1, 20, 1),
        [typeof(AdminPaymentDetail)] = () => new AdminPaymentDetail(Item, null, Created.AddMinutes(1), 1100_00,
            [new AdminRefundDto(Id, 1000_00, RefundStatus.Processed, "rfnd_NqL4bU8tRx3f0N", "Goodwill refund for a late start", "Owner", null, Created.AddDays(1), Created.AddDays(1).AddMinutes(2))]),
        [typeof(CreateRefundRequest)] = () => new CreateRefundRequest(1000_00, "Goodwill refund for a late start"),
        [typeof(PaymentSummaryDto)] = () => new PaymentSummaryDto(new DateOnly(2026, 12, 6), new DateOnly(2026, 12, 7), Totals, Totals, Totals,
            [new PaymentDayDto(new DateOnly(2026, 12, 6), Totals), new PaymentDayDto(new DateOnly(2026, 12, 7), new PaymentTotalsDto(0, 0, 0, 0))]),
        [typeof(PurposePaymentDto)] = () => new PurposePaymentDto(Id, PaymentStatus.Captured, 2100_00, 0, false),
        [typeof(WebhookAck)] = () => new WebhookAck(true),
    };

    public static bool TryGet(Type type, out JsonNode? example)
    {
        example = Examples.TryGetValue(type, out var make)
            ? JsonSerializer.SerializeToNode(make(), type, AstroJson.Options)
            : null;
        return example is not null;
    }
}
