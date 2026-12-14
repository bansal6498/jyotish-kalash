using System.Text.Json;
using System.Text.Json.Nodes;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Payments;
using JyotishKalash.Application.Shop;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Shop;

namespace JyotishKalash.Api.OpenApi;

/// <summary>Swagger examples for the shop endpoints, built from the real DTOs.</summary>
internal static class ShopExamples
{
    private static readonly TimeSpan Ist = TimeSpan.FromMinutes(330);
    private static readonly Guid CategoryId = Guid.Parse("0193b0a1-1a2b-7c3d-8e4f-5a6b7c8d9e01");
    private static readonly Guid ProductId = Guid.Parse("0193b0a1-2b3c-7d4e-9f5a-6b7c8d9e0f12");
    private static readonly Guid OrderId = Guid.Parse("0193b0a1-3c4d-7e5f-8a6b-7c8d9e0f1a23");
    private static readonly Guid AddressId = Guid.Parse("0193b0a1-4d5e-7f6a-9b7c-8d9e0f1a2b34");
    private static readonly Guid UserId = Guid.Parse("0193b0a1-5e6f-7a7b-8c8d-9e0f1a2b3c45");
    private static readonly DateTimeOffset Placed = new(2026, 12, 14, 18, 5, 0, Ist);
    private const string Image = "https://cdn.jyotishkalash.in/uploads/yellow-sapphire.jpg";

    private static readonly ShopCategoryDto Category = new(CategoryId, "Gemstones", "रत्न", "gemstones", null);

    private static readonly ShopProductListItemDto ListItem = new(ProductId, CategoryId, "Yellow Sapphire 5.25 ct", "पुखराज 5.25 कैरेट", 5150_00, 6000_00, Image, true, true, true);

    private static readonly ShopProductDto Product = new(
        ProductId, CategoryId, "Yellow Sapphire 5.25 ct", "पुखराज 5.25 कैरेट", "Natural Ceylon yellow sapphire.", "प्राकृतिक सीलोन पुखराज।",
        "Strengthens Jupiter.", "गुरु ग्रह को बल देता है।", "YS-525", 5150_00, 6000_00, 3, 4, 2, true, "GIA lab report no. 2241234567", [Image]);

    private static readonly CartDto Cart = new(
        [new CartLineDto(ProductId, "Yellow Sapphire 5.25 ct", "पुखराज 5.25 कैरेट", Image, 5150_00, 1, 5150_00, 4, true)],
        5150_00, 0, 150_00, 5150_00, 999_00, true);

    private static readonly AddressSnapshot Address = new("Priya Sharma", "+919876543210", "12/4 Civil Lines", null, "Kanpur", "Uttar Pradesh", "208001", "Near Phool Bagh");

    private static readonly ShopOrderDto Order = new(
        OrderId, "S-7K3M9Q", ShopOrderStatus.Shipped,
        [new ShopOrderItemDto(ProductId, "Yellow Sapphire 5.25 ct", "पुखराज 5.25 कैरेट", "YS-525", Image, 5150_00, 1, 5150_00, 3, 150_00)],
        5150_00, 0, 150_00, 5150_00, Address, null, "India Post", "EE123456789IN", null, false, false, null, "JK/2026-27/000043",
        [
            new ShopOrderStepDto(ShopOrderStatus.PendingPayment, Placed),
            new ShopOrderStepDto(ShopOrderStatus.Paid, Placed.AddMinutes(2)),
            new ShopOrderStepDto(ShopOrderStatus.Packed, Placed.AddDays(1)),
            new ShopOrderStepDto(ShopOrderStatus.Shipped, Placed.AddDays(1).AddHours(3)),
        ],
        new PurposePaymentDto(OrderId, PaymentStatus.Captured, 5150_00, 0, false), Placed);

    private static readonly ShopOrderListItemDto OrderItem = new(OrderId, "S-7K3M9Q", ShopOrderStatus.Shipped, 5150_00, 1, "Yellow Sapphire 5.25 ct", "पुखराज 5.25 कैरेट", Image, Placed);

    private static readonly AdminShopProductDto AdminProduct = new(
        ProductId, CategoryId, "Yellow Sapphire 5.25 ct", "पुखराज 5.25 कैरेट", "Natural Ceylon yellow sapphire.", "प्राकृतिक सीलोन पुखराज।",
        "Strengthens Jupiter.", "गुरु ग्रह को बल देता है।", "YS-525", 5150_00, 6000_00, 3, "7103", 2, true, 2, true, "GIA lab report no. 2241234567", true, true, 0, [Image]);

    private static readonly AdminShopOrderListItem AdminOrderItem = new(OrderId, "S-7K3M9Q", ShopOrderStatus.Paid, UserId, "Priya Sharma", "Kanpur", 1, 5150_00, Placed, Placed.AddMinutes(2));

    private static readonly Dictionary<Type, Func<object>> Examples = new()
    {
        [typeof(ShopCategoryDto)] = () => Category,
        [typeof(IReadOnlyList<ShopCategoryDto>)] = () => new[] { Category },
        [typeof(ShopProductListItemDto)] = () => ListItem,
        [typeof(PagedResult<ShopProductListItemDto>)] = () => new PagedResult<ShopProductListItemDto>([ListItem], 1, 20, 1),
        [typeof(ShopProductDto)] = () => Product,
        [typeof(CartDto)] = () => Cart,
        [typeof(AddCartItemRequest)] = () => new AddCartItemRequest(ProductId, 1),
        [typeof(UpdateCartItemRequest)] = () => new UpdateCartItemRequest(2),
        [typeof(CreateShopOrderRequest)] = () => new CreateShopOrderRequest(AddressId, "Please pack with care."),
        [typeof(CancelShopOrderRequest)] = () => new CancelShopOrderRequest("Ordered by mistake"),
        [typeof(ShopOrderDto)] = () => Order,
        [typeof(ShopOrderListItemDto)] = () => OrderItem,
        [typeof(PagedResult<ShopOrderListItemDto>)] = () => new PagedResult<ShopOrderListItemDto>([OrderItem], 1, 20, 1),
        [typeof(AdminShopCategoryDto)] = () => new AdminShopCategoryDto(CategoryId, "Gemstones", "रत्न", "gemstones", null, 0, true, 12),
        [typeof(SaveShopCategoryRequest)] = () => new SaveShopCategoryRequest("Gemstones", "रत्न", "gemstones"),
        [typeof(ReorderRequest)] = () => new ReorderRequest([CategoryId]),
        [typeof(AdminShopProductDto)] = () => AdminProduct,
        [typeof(PagedResult<AdminShopProductDto>)] = () => new PagedResult<AdminShopProductDto>([AdminProduct], 1, 50, 1),
        [typeof(SaveShopProductRequest)] = () => new SaveShopProductRequest(
            CategoryId, "Yellow Sapphire 5.25 ct", "पुखराज 5.25 कैरेट", "Natural Ceylon yellow sapphire.", "प्राकृतिक सीलोन पुखराज।",
            "Strengthens Jupiter.", "गुरु ग्रह को बल देता है।", "YS-525", 5150_00, 6000_00, 3, "7103", 2, true, "GIA lab report no. 2241234567", true, true, [Image], 4),
        [typeof(AdjustStockRequest)] = () => new AdjustStockRequest(5, "New lot received"),
        [typeof(AdminShopOrderListItem)] = () => AdminOrderItem,
        [typeof(PagedResult<AdminShopOrderListItem>)] = () => new PagedResult<AdminShopOrderListItem>([AdminOrderItem], 1, 50, 1),
        [typeof(AdminShopOrderDto)] = () => new AdminShopOrderDto(Order, UserId, "Priya Sharma", "+919876543210", [ShopOrderStatus.Delivered]),
        [typeof(UpdateShopOrderStatusRequest)] = () => new UpdateShopOrderStatusRequest(ShopOrderStatus.Shipped, "India Post", "EE123456789IN"),
        [typeof(AdminCancelShopOrderRequest)] = () => new AdminCancelShopOrderRequest("Stone failed our quality check"),
    };

    public static bool TryGet(Type type, out JsonNode? example)
    {
        example = Examples.TryGetValue(type, out var make)
            ? JsonSerializer.SerializeToNode(make(), type, AstroJson.Options)
            : null;
        return example is not null;
    }
}
