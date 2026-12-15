using System.Globalization;
using System.Net;
using System.Text;
using JyotishKalash.Domain.Poojas;

namespace JyotishKalash.Application.Poojas;

/// <summary>
/// The pooja certificate: a one-page printable HTML document in English and Hindi, made from the completed booking. The
/// app turns it into a PDF (expo-print), like the shop invoice. Nothing is stored; it is rendered on each download.
/// </summary>
public static class PoojaCertificate
{
    private static readonly CultureInfo India = CultureInfo.GetCultureInfo("en-IN");

    private static readonly string[] HiMonths =
        ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];

    public static string Render(PoojaBooking booking, IReadOnlyList<PoojaParticipant> participants, string astrologerEn, string astrologerHi)
    {
        ArgumentNullException.ThrowIfNull(booking);
        ArgumentNullException.ThrowIfNull(participants);

        var date = booking.PoojaDate ?? throw new InvalidOperationException("A certificate needs the pooja date.");
        var dateEn = date.ToString("d MMMM yyyy", India);
        var dateHi = string.Create(CultureInfo.InvariantCulture, $"{date.Day} {HiMonths[date.Month - 1]} {date.Year}");

        var html = new StringBuilder();
        html.Append("<!DOCTYPE html><html lang=\"hi\"><head><meta charset=\"utf-8\"><title>Pooja certificate ").Append(E(booking.BookingNumber)).Append("</title>")
            .Append("<style>")
            .Append("@page{size:A4;margin:14mm}body{font-family:'Noto Sans Devanagari','Noto Sans',system-ui,sans-serif;color:#1b2340;margin:0}")
            .Append(".frame{border:3px double #b8892b;padding:28px 32px;min-height:250mm;box-sizing:border-box;text-align:center}")
            .Append("h1{font-size:28px;margin:4px 0;color:#1b2340}h2{font-size:20px;margin:0 0 18px;color:#b8892b;font-weight:600}")
            .Append(".om{font-size:34px;color:#b8892b}.lead{font-size:15px;line-height:1.7;margin:12px 0}.pooja{font-size:22px;font-weight:700;margin:6px 0}")
            .Append("table{border-collapse:collapse;margin:16px auto;width:100%}th,td{border:1px solid #d8c6a0;padding:6px 8px;font-size:13px;text-align:left}")
            .Append("th{background:#f7efdc}.sankalp{font-style:italic;font-size:14px;margin:12px 0}.foot{display:flex;justify-content:space-between;margin-top:48px;font-size:13px}")
            .Append(".sign{border-top:1px solid #1b2340;padding-top:6px;min-width:200px}.ref{color:#555;font-size:12px;margin-top:24px}")
            .Append("</style></head><body><div class=\"frame\">")
            .Append("<div class=\"om\">ॐ</div>")
            .Append("<h1>पूजा प्रमाण पत्र</h1><h2>Pooja Certificate</h2>")
            .Append("<p class=\"lead\">यह प्रमाणित किया जाता है कि</p>")
            .Append("<p class=\"pooja\">").Append(E(booking.PoojaNameHiSnapshot)).Append("</p>")
            .Append("<p class=\"lead\">").Append(E(dateHi)).Append(" को ").Append(E(booking.PlaceNameHiSnapshot))
            .Append(" में नीचे दिए गए यजमानों के लिए विधि-विधान से संपन्न की गई।</p>")
            .Append("<p class=\"lead\">This is to certify that <strong>").Append(E(booking.PoojaNameEnSnapshot)).Append("</strong> was performed with due rites on <strong>")
            .Append(E(dateEn)).Append("</strong> at <strong>").Append(E(booking.PlaceNameEnSnapshot)).Append("</strong> for:</p>");

        html.Append("<table><thead><tr><th>#</th><th>नाम / Name</th><th>पिता / Father</th><th>दादा / Grandfather</th><th>गोत्र / Gotra</th></tr></thead><tbody>");
        for (var i = 0; i < participants.Count; i++)
        {
            var p = participants[i];
            html.Append("<tr><td>").Append((i + 1).ToString(CultureInfo.InvariantCulture)).Append("</td><td>").Append(E(p.Name))
                .Append("</td><td>").Append(E(p.FatherName)).Append("</td><td>").Append(E(p.GrandfatherName)).Append("</td><td>").Append(E(p.Gotra)).Append("</td></tr>");
        }

        html.Append("</tbody></table>");
        if (!string.IsNullOrWhiteSpace(booking.SankalpText))
        {
            html.Append("<p class=\"sankalp\">संकल्प / Sankalp: ").Append(E(booking.SankalpText)).Append("</p>");
        }

        html.Append("<div class=\"foot\"><div>").Append(E(dateEn)).Append("<br>").Append(E(dateHi)).Append("</div>")
            .Append("<div class=\"sign\">").Append(E(astrologerHi)).Append("<br>").Append(E(astrologerEn)).Append("</div></div>")
            .Append("<p class=\"ref\">Booking ").Append(E(booking.BookingNumber)).Append(" · Jyotish Kalash</p>")
            .Append("</div></body></html>");
        return html.ToString();
    }

    private static string E(string? value) => WebUtility.HtmlEncode(value ?? string.Empty);
}
