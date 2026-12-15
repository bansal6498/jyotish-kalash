namespace JyotishKalash.Application.Shop;

/// <summary>One line to price: a unit price (GST included), a quantity and the GST rate.</summary>
public sealed record PricingLine(long UnitPricePaise, int Quantity, decimal GstRatePercent);

/// <summary>Priced line: the line total and the GST it contains.</summary>
public sealed record PricedLine(long TotalPaise, long TaxPaise);

/// <summary>Order totals. <see cref="TaxPaise"/> is contained in <see cref="SubtotalPaise"/>, not added to it.</summary>
public sealed record OrderTotals(IReadOnlyList<PricedLine> Lines, long SubtotalPaise, long ShippingPaise, long TaxPaise, long TotalPaise);

/// <summary>Shipping rule: a flat charge, free once the subtotal reaches a threshold.</summary>
public sealed record ShippingRule(long FlatPaise, long FreeFromPaise);

/// <summary>
/// Shop pricing, on the server only. Prices are GST-inclusive: the tax in a line is worked back as
/// total × rate / (100 + rate), rounded half away from zero to the paisa, per line. Shipping carries no GST (placeholder
/// decision until the accountant confirms).
/// </summary>
public static class ShopPricing
{
    public static PricedLine PriceLine(PricingLine line)
    {
        ArgumentNullException.ThrowIfNull(line);
        ArgumentOutOfRangeException.ThrowIfNegative(line.UnitPricePaise);
        ArgumentOutOfRangeException.ThrowIfLessThan(line.Quantity, 1);
        ArgumentOutOfRangeException.ThrowIfNegative(line.GstRatePercent);

        var total = checked(line.UnitPricePaise * line.Quantity);
        return new PricedLine(total, TaxIncluded(total, line.GstRatePercent));
    }

    /// <summary>The GST contained in a GST-inclusive amount.</summary>
    public static long TaxIncluded(long grossPaise, decimal ratePercent) =>
        ratePercent == 0 ? 0 : (long)Math.Round(grossPaise * ratePercent / (100m + ratePercent), MidpointRounding.AwayFromZero);

    public static long Shipping(long subtotalPaise, ShippingRule rule)
    {
        ArgumentNullException.ThrowIfNull(rule);
        return subtotalPaise == 0 || subtotalPaise >= rule.FreeFromPaise ? 0 : rule.FlatPaise;
    }

    public static OrderTotals Price(IReadOnlyList<PricingLine> lines, ShippingRule rule)
    {
        ArgumentNullException.ThrowIfNull(lines);
        var priced = lines.Select(PriceLine).ToList();
        var subtotal = priced.Sum(l => l.TotalPaise);
        var tax = priced.Sum(l => l.TaxPaise);
        var shipping = Shipping(subtotal, rule);
        return new OrderTotals(priced, subtotal, shipping, tax, subtotal + shipping);
    }
}
