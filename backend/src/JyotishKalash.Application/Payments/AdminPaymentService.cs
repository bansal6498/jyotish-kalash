using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Application.Payments;

/// <summary>Admin: payments list and detail, owner refunds, daily totals for the dashboard.</summary>
public sealed class AdminPaymentService(IAppDbContext db, RefundService refunds, IOptions<AstrologyOptions> astrology, TimeProvider timeProvider)
{
    private readonly TimeZoneInfo _zone = TimeZoneInfo.FindSystemTimeZoneById(astrology.Value.HomeTimeZoneId);

    public async Task<PagedResult<AdminPaymentListItem>> ListAsync(AdminPaymentsQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        // Abandoned orders (never attempted) are left out unless asked for by status.
        var payments = db.Payments.AsNoTracking().Where(p => query.Status != null || p.Status != PaymentStatus.Created);
        if (query.From is { } from)
        {
            var start = StartOfDay(from);
            payments = payments.Where(p => p.CreatedAt >= start);
        }

        if (query.To is { } to)
        {
            var end = StartOfDay(to.AddDays(1));
            payments = payments.Where(p => p.CreatedAt < end);
        }

        if (query.Status is { } status)
        {
            payments = payments.Where(p => p.Status == status);
        }

        if (query.PurposeType is { } purpose)
        {
            payments = payments.Where(p => p.PurposeType == purpose);
        }

        var rows = payments.Join(db.Users.IgnoreQueryFilters(), p => p.UserId, u => u.Id, (p, u) => new { Payment = p, User = u });
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            var digits = new string(term.Where(char.IsDigit).ToArray());
            rows = rows.Where(r => r.Payment.RazorpayOrderId == term || r.Payment.RazorpayPaymentId == term || r.Payment.InvoiceNumber == term
                || (r.User.Name != null && r.User.Name.Contains(term))
                || (digits.Length >= 4 && r.User.PhoneNumber.Contains(digits)));
        }

        var total = await rows.CountAsync(cancellationToken);
        var page = await rows.OrderByDescending(r => r.Payment.CreatedAt)
            .Skip((query.Page - 1) * query.PageSize).Take(query.PageSize)
            .ToListAsync(cancellationToken);
        var references = await ReferencesAsync(page.Select(r => r.Payment).ToList(), cancellationToken);
        return new PagedResult<AdminPaymentListItem>(page.Select(r => ToItem(new Row(r.Payment, r.User), references)).ToList(), query.Page, query.PageSize, total);
    }

    public async Task<AdminPaymentDetail> GetAsync(Guid id, CancellationToken cancellationToken)
    {
        var p = await db.Payments.AsNoTracking().Include(x => x.Refunds).FirstOrDefaultAsync(x => x.Id == id, cancellationToken)
            ?? throw new NotFoundException(nameof(Payment));
        var row = new Row(p, await db.Users.IgnoreQueryFilters().AsNoTracking().FirstAsync(u => u.Id == p.UserId, cancellationToken));
        var adminIds = p.Refunds.Where(r => r.InitiatedByAdminId != null).Select(r => r.InitiatedByAdminId!.Value).Distinct().ToList();
        var admins = await db.AdminUsers.AsNoTracking().Where(a => adminIds.Contains(a.Id)).ToDictionaryAsync(a => a.Id, a => a.Name, cancellationToken);
        var references = await ReferencesAsync([p], cancellationToken);
        var refundable = p.Status is PaymentStatus.Captured or PaymentStatus.PartiallyRefunded ? p.AmountPaise - p.RefundRequestedPaise : 0;

        return new AdminPaymentDetail(
            ToItem(row, references),
            p.FailureReason,
            p.FulfilledAt is { } f ? InZone(f) : null,
            Math.Max(0, refundable),
            p.Refunds.OrderByDescending(r => r.CreatedAt).Select(r => new AdminRefundDto(
                r.Id, r.AmountPaise, r.Status, r.RazorpayRefundId, r.Reason,
                r.InitiatedByAdminId is { } a ? admins.GetValueOrDefault(a) : null,
                r.Error, InZone(r.CreatedAt), r.ProcessedAt is { } at ? InZone(at) : null)).ToList());
    }

    /// <summary>Owner refund (full when no amount is given). Written to the audit log.</summary>
    public async Task<AdminPaymentDetail> RefundAsync(Guid adminId, Guid id, CreateRefundRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        await refunds.RefundAsync(adminId, id, request.AmountPaise, request.Reason, cancellationToken);
        db.ClearChangeTracker();
        return await GetAsync(id, cancellationToken);
    }

    /// <summary>Received (by capture time) and refunded (by processed time) per IST day.</summary>
    public async Task<PaymentSummaryDto> SummaryAsync(PaymentSummaryQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var today = DateOnly.FromDateTime(InZone(timeProvider.GetUtcNow()).DateTime);
        var to = query.To ?? today;
        var from = query.From ?? to.AddDays(-29);
        var monthStart = new DateOnly(today.Year, today.Month, 1);
        var first = from < monthStart ? from : monthStart;
        var last = to > today ? to : today;

        var start = StartOfDay(first);
        var end = StartOfDay(last.AddDays(1));
        var captured = await db.Payments.AsNoTracking()
            .Where(p => p.CapturedAt >= start && p.CapturedAt < end)
            .Select(p => new { At = p.CapturedAt!.Value, p.AmountPaise })
            .ToListAsync(cancellationToken);
        var refunded = await db.Refunds.AsNoTracking()
            .Where(r => r.Status == RefundStatus.Processed && r.ProcessedAt >= start && r.ProcessedAt < end)
            .Select(r => new { At = r.ProcessedAt!.Value, r.AmountPaise })
            .ToListAsync(cancellationToken);

        var capturedByDay = captured.GroupBy(c => Day(c.At)).ToDictionary(g => g.Key, g => (Sum: g.Sum(x => x.AmountPaise), Count: g.Count()));
        var refundedByDay = refunded.GroupBy(r => Day(r.At)).ToDictionary(g => g.Key, g => g.Sum(x => x.AmountPaise));

        PaymentTotalsDto Totals(DateOnly a, DateOnly b)
        {
            long c = 0, r = 0;
            var n = 0;
            for (var d = a; d <= b; d = d.AddDays(1))
            {
                if (capturedByDay.TryGetValue(d, out var day))
                {
                    c += day.Sum;
                    n += day.Count;
                }

                r += refundedByDay.GetValueOrDefault(d);
            }

            return new PaymentTotalsDto(c, r, c - r, n);
        }

        var days = new List<PaymentDayDto>();
        for (var d = from; d <= to; d = d.AddDays(1))
        {
            days.Add(new PaymentDayDto(d, Totals(d, d)));
        }

        return new PaymentSummaryDto(from, to, Totals(from, to), Totals(today, today), Totals(monthStart, today), days);
    }

    private async Task<Dictionary<Guid, string>> ReferencesAsync(IReadOnlyCollection<Payment> payments, CancellationToken cancellationToken)
    {
        var consultationIds = payments.Where(p => p.PurposeType == PaymentPurposeType.Consultation).Select(p => p.PurposeId).Distinct().ToList();
        var orderIds = payments.Where(p => p.PurposeType == PaymentPurposeType.ShopOrder).Select(p => p.PurposeId).Distinct().ToList();
        var references = consultationIds.Count == 0
            ? []
            : await db.ConsultationBookings.AsNoTracking().Where(b => consultationIds.Contains(b.Id))
                .ToDictionaryAsync(b => b.Id, b => b.BookingNumber, cancellationToken);
        var poojaIds = payments.Where(p => p.PurposeType == PaymentPurposeType.Pooja).Select(p => p.PurposeId).Distinct().ToList();
        if (poojaIds.Count > 0)
        {
            var poojaBookings = await db.PoojaBookings.AsNoTracking().Where(b => poojaIds.Contains(b.Id)).Select(b => new { b.Id, b.BookingNumber }).ToListAsync(cancellationToken);
            foreach (var b in poojaBookings)
            {
                references[b.Id] = b.BookingNumber;
            }
        }

        if (orderIds.Count > 0)
        {
            var orders = await db.ShopOrders.AsNoTracking().Where(o => orderIds.Contains(o.Id)).Select(o => new { o.Id, o.OrderNumber }).ToListAsync(cancellationToken);
            foreach (var o in orders)
            {
                references[o.Id] = o.OrderNumber;
            }
        }

        return references;
    }

    private AdminPaymentListItem ToItem(Row row, Dictionary<Guid, string> references)
    {
        var p = row.Payment;
        return new AdminPaymentListItem(
            p.Id, p.PurposeType, p.PurposeId, references.GetValueOrDefault(p.PurposeId), p.Description,
            p.UserId, row.User.Name, row.User.PhoneNumber, p.AmountPaise, p.RefundedPaise, p.Status, p.Method,
            p.RazorpayOrderId, p.RazorpayPaymentId, p.InvoiceNumber, InZone(p.CreatedAt), p.CapturedAt is { } c ? InZone(c) : null);
    }

    private DateTimeOffset StartOfDay(DateOnly date)
    {
        var local = date.ToDateTime(TimeOnly.MinValue);
        return new DateTimeOffset(local, _zone.GetUtcOffset(local));
    }

    private DateOnly Day(DateTimeOffset instant) => DateOnly.FromDateTime(InZone(instant).DateTime);

    private DateTimeOffset InZone(DateTimeOffset instant) => TimeZoneInfo.ConvertTime(instant, _zone);

    private sealed record Row(Payment Payment, User User);
}
