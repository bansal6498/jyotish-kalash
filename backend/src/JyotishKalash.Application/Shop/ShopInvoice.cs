using System.Globalization;
using System.Net;
using System.Text;
using JyotishKalash.Domain.Settings;
using JyotishKalash.Domain.Shop;

namespace JyotishKalash.Application.Shop;

/// <summary>
/// A simple printable tax invoice (HTML, English). Prices are GST-inclusive, so each line shows its taxable value and the
/// GST contained in it, with a summary by rate. CGST/SGST vs IGST is not split yet (needs the seller's state confirmed).
/// </summary>
public static class ShopInvoice
{
    private static readonly CultureInfo India = CultureInfo.GetCultureInfo("en-IN");

    public static string Render(ShopOrder order, AddressSnapshot? address, AppSettings seller, TimeZoneInfo zone)
    {
        ArgumentNullException.ThrowIfNull(order);
        ArgumentNullException.ThrowIfNull(seller);
        ArgumentNullException.ThrowIfNull(zone);

        var paidAt = TimeZoneInfo.ConvertTime(order.PaidAt ?? order.CreatedAt, zone);
        var html = new StringBuilder();
        html.Append("<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>Invoice ").Append(E(order.InvoiceNumber)).Append("</title>")
            .Append("<style>body{font-family:system-ui,sans-serif;margin:24px;color:#111}table{border-collapse:collapse;width:100%;margin-top:12px}")
            .Append("th,td{border:1px solid #ccc;padding:6px;text-align:left;font-size:13px}td.n,th.n{text-align:right}h1{font-size:20px}</style></head><body>")
            .Append("<h1>Tax invoice</h1>")
            .Append("<p><strong>").Append(E(seller.InvoiceLegalName ?? "Jyotish Kalash")).Append("</strong><br>").Append(E(seller.InvoiceAddress))
            .Append(seller.Gstin is null ? string.Empty : "<br>GSTIN: " + E(seller.Gstin)).Append("</p>")
            .Append("<p>Invoice: <strong>").Append(E(order.InvoiceNumber)).Append("</strong><br>Order: ").Append(E(order.OrderNumber))
            .Append("<br>Date: ").Append(paidAt.ToString("dd MMM yyyy", India)).Append("</p>");
        if (address is not null)
        {
            html.Append("<p><strong>Ship to</strong><br>").Append(E(address.Name)).Append("<br>").Append(E(address.Line1))
                .Append(address.Line2 is null ? string.Empty : "<br>" + E(address.Line2))
                .Append("<br>").Append(E(address.City)).Append(", ").Append(E(address.State)).Append(' ').Append(E(address.Pincode)).Append("</p>");
        }

        html.Append("<table><thead><tr><th>Item</th><th>HSN</th><th class=\"n\">Qty</th><th class=\"n\">Rate (incl. GST)</th>")
            .Append("<th class=\"n\">Taxable value</th><th class=\"n\">GST %</th><th class=\"n\">GST</th><th class=\"n\">Amount</th></tr></thead><tbody>");
        foreach (var item in order.Items.OrderBy(i => i.CreatedAt))
        {
            var gross = item.PricePaise * item.Quantity;
            html.Append("<tr><td>").Append(E(item.NameEnSnapshot)).Append("<br><small>").Append(E(item.SkuSnapshot)).Append("</small></td>")
                .Append("<td>").Append(E(item.HsnCodeSnapshot)).Append("</td>")
                .Append("<td class=\"n\">").Append(item.Quantity.ToString(CultureInfo.InvariantCulture)).Append("</td>")
                .Append("<td class=\"n\">").Append(Rs(item.PricePaise)).Append("</td>")
                .Append("<td class=\"n\">").Append(Rs(gross - item.TaxPaise)).Append("</td>")
                .Append("<td class=\"n\">").Append(item.GstRatePercent.ToString("0.##", CultureInfo.InvariantCulture)).Append("</td>")
                .Append("<td class=\"n\">").Append(Rs(item.TaxPaise)).Append("</td>")
                .Append("<td class=\"n\">").Append(Rs(gross)).Append("</td></tr>");
        }

        html.Append("</tbody></table><table><tbody>")
            .Append("<tr><td>Subtotal (incl. GST)</td><td class=\"n\">").Append(Rs(order.SubtotalPaise)).Append("</td></tr>");
        foreach (var rate in order.Items.GroupBy(i => i.GstRatePercent).OrderBy(g => g.Key))
        {
            html.Append("<tr><td>GST @ ").Append(rate.Key.ToString("0.##", CultureInfo.InvariantCulture)).Append("% included</td><td class=\"n\">")
                .Append(Rs(rate.Sum(i => i.TaxPaise))).Append("</td></tr>");
        }

        html.Append("<tr><td>Shipping</td><td class=\"n\">").Append(Rs(order.ShippingPaise)).Append("</td></tr>")
            .Append("<tr><td><strong>Total paid</strong></td><td class=\"n\"><strong>").Append(Rs(order.TotalPaise)).Append("</strong></td></tr>")
            .Append("</tbody></table></body></html>");
        return html.ToString();
    }

    private static string Rs(long paise) => "₹" + (paise / 100m).ToString("#,##0.00", India);

    private static string E(string? value) => WebUtility.HtmlEncode(value ?? string.Empty);
}
