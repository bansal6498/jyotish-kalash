using System.Globalization;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Payments;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Infrastructure.Payments;

/// <summary>
/// Receipt numbers <c>{prefix}/{FY}/{000001}</c>, one series per Indian financial year (April–March, IST). On SQL Server
/// the counter row is created if missing and incremented in a single locked statement, so concurrent captures never share
/// a number. Other providers (unit tests) use a plain read-modify-write.
/// </summary>
public sealed class SqlInvoiceNumbers(AppDbContext db, IOptions<PaymentOptions> options, IOptions<AstrologyOptions> astrology) : IInvoiceNumbers
{
    public async Task<string> NextAsync(DateTimeOffset capturedAt, CancellationToken cancellationToken)
    {
        var year = FinancialYear(capturedAt, TimeZoneInfo.FindSystemTimeZoneById(astrology.Value.HomeTimeZoneId));
        long number;
        if (db.Database.IsRelational())
        {
            var result = await db.Database.SqlQuery<long>(
                $"""
                SET NOCOUNT ON;
                MERGE InvoiceSequences WITH (HOLDLOCK) AS t
                USING (SELECT {year} AS FinancialYear) AS s ON t.FinancialYear = s.FinancialYear
                WHEN MATCHED THEN UPDATE SET LastNumber = t.LastNumber + 1
                WHEN NOT MATCHED THEN INSERT (FinancialYear, LastNumber) VALUES (s.FinancialYear, 1)
                OUTPUT inserted.LastNumber AS Value;
                """).ToListAsync(cancellationToken);
            number = result.Single();
        }
        else
        {
            var row = await db.InvoiceSequences.FirstOrDefaultAsync(s => s.FinancialYear == year, cancellationToken);
            if (row is null)
            {
                row = new InvoiceSequence { FinancialYear = year };
                db.InvoiceSequences.Add(row);
            }

            number = ++row.LastNumber;
            await db.SaveChangesAsync(cancellationToken);
        }

        return $"{options.Value.InvoicePrefix}/{year}/{number.ToString("D6", CultureInfo.InvariantCulture)}";
    }

    /// <summary>E.g. 2026-12-09 → <c>2026-27</c>; 2027-03-31 → <c>2026-27</c>; 2027-04-01 → <c>2027-28</c>.</summary>
    public static string FinancialYear(DateTimeOffset instant, TimeZoneInfo zone)
    {
        var local = TimeZoneInfo.ConvertTime(instant, zone);
        var start = local.Month >= 4 ? local.Year : local.Year - 1;
        return string.Create(CultureInfo.InvariantCulture, $"{start}-{(start + 1) % 100:D2}");
    }
}
