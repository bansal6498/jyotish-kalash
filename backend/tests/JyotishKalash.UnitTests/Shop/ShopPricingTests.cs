using JyotishKalash.Application.Shop;

namespace JyotishKalash.UnitTests.Shop;

public sealed class ShopPricingTests
{
    private static readonly ShippingRule Rule = new(99_00, 999_00);

    [Theory]
    [InlineData(103_00, 3, 3_00)] // ₹103 incl. 3% → ₹3 GST
    [InlineData(105_00, 5, 5_00)] // ₹105 incl. 5% → ₹5 GST
    [InlineData(118_00, 18, 18_00)]
    [InlineData(100_00, 0, 0)]
    [InlineData(1_00, 3, 3)] // 2.91 paise rounds to 3
    public void Tax_is_worked_back_out_of_a_gst_inclusive_price(long gross, decimal rate, long expectedTax) =>
        Assert.Equal(expectedTax, ShopPricing.TaxIncluded(gross, rate));

    [Fact]
    public void Tax_is_rounded_per_line_half_away_from_zero()
    {
        // 2 × ₹525.50 at 5%: 105100 × 5 / 105 = 5004.76… → 5005 paise.
        var line = ShopPricing.PriceLine(new PricingLine(525_50, 2, 5));
        Assert.Equal(1051_00, line.TotalPaise);
        Assert.Equal(5005, line.TaxPaise);
    }

    [Theory]
    [InlineData(0, 0)] // empty cart ships nothing
    [InlineData(500_00, 99_00)]
    [InlineData(998_99, 99_00)]
    [InlineData(999_00, 0)] // free from the threshold, inclusive
    [InlineData(5000_00, 0)]
    public void Shipping_is_flat_until_the_free_threshold(long subtotal, long expected) =>
        Assert.Equal(expected, ShopPricing.Shipping(subtotal, Rule));

    [Fact]
    public void Order_total_is_subtotal_plus_shipping_and_tax_is_contained()
    {
        var totals = ShopPricing.Price([new PricingLine(103_00, 2, 3), new PricingLine(250_00, 1, 18)], Rule);

        Assert.Equal(456_00, totals.SubtotalPaise);
        Assert.Equal(99_00, totals.ShippingPaise);
        Assert.Equal(555_00, totals.TotalPaise);

        // 20600 × 3/103 = 600; 25000 × 18/118 = 3813.56 → 3814.
        Assert.Equal(600 + 3814, totals.TaxPaise);
        Assert.Equal([600L, 3814L], totals.Lines.Select(l => l.TaxPaise));
    }

    [Fact]
    public void Bad_lines_are_refused()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => ShopPricing.PriceLine(new PricingLine(100_00, 0, 3)));
        Assert.Throws<ArgumentOutOfRangeException>(() => ShopPricing.PriceLine(new PricingLine(-1, 1, 3)));
        Assert.Throws<ArgumentOutOfRangeException>(() => ShopPricing.PriceLine(new PricingLine(100_00, 1, -3)));
    }
}
