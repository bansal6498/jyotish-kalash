using JyotishKalash.Domain.Poojas;

namespace JyotishKalash.Application.Poojas;

/// <summary>Pooja business rules that do not need the database: amounts, fees, cutoffs and status after a payment.</summary>
public static class PoojaRules
{
    public const int MinAdvancePercent = 10;

    public const int MaxAdvancePercent = 90;

    public const int MaxParticipantsLimit = 20;

    /// <summary>
    /// The advance for a price: <paramref name="percent"/> of it, rounded up to whole rupees, and never the full price
    /// (so a balance is always left).
    /// </summary>
    public static long AdvanceAmount(long pricePaise, int percent)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(pricePaise, 0);
        ArgumentOutOfRangeException.ThrowIfLessThan(percent, MinAdvancePercent);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(percent, MaxAdvancePercent);

        if (pricePaise == 0)
        {
            return 0;
        }

        var exact = pricePaise * percent / 100m;
        var rupees = (long)Math.Ceiling(exact / 100m) * 100;
        return Math.Min(rupees, pricePaise - 1);
    }

    /// <summary>The amount the first payment asks for.</summary>
    public static long FirstPayment(long pricePaise, bool payAdvance, long advancePaise) => payAdvance ? advancePaise : pricePaise;

    /// <summary>Fee kept on a user cancellation: <paramref name="percent"/> of what was paid, rounded to the nearest paisa.</summary>
    public static long CancellationFee(long paidPaise, int percent)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(paidPaise, 0);
        ArgumentOutOfRangeException.ThrowIfLessThan(percent, 0);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(percent, 100);
        return (long)Math.Round(paidPaise * percent / 100m, MidpointRounding.AwayFromZero);
    }

    /// <summary>
    /// The user may cancel in the app until the end of the day before the pooja (IST), or at any time while no date is
    /// set. Unpaid bookings can always be cancelled. Completed and closed bookings never.
    /// </summary>
    public static bool UserCanCancel(PoojaBookingStatus status, DateOnly? poojaDate, DateOnly todayIst) => status switch
    {
        PoojaBookingStatus.PendingPayment => true,
        PoojaBookingStatus.AdvancePaid or PoojaBookingStatus.FullyPaid or PoojaBookingStatus.Scheduled => poojaDate is not { } date || todayIst < date,
        _ => false,
    };

    /// <summary>The earliest pooja date: <paramref name="minDaysAhead"/> days after booking, and never in the past.</summary>
    public static DateOnly EarliestDate(DateOnly bookedOnIst, DateOnly todayIst, int minDaysAhead)
    {
        var fromBooking = bookedOnIst.AddDays(minDaysAhead);
        return fromBooking > todayIst ? fromBooking : todayIst;
    }

    /// <summary>The status once <paramref name="paidPaise"/> has been received.</summary>
    public static PoojaBookingStatus StatusAfterPayment(PoojaBookingStatus current, long paidPaise, long pricePaise, DateOnly? poojaDate)
    {
        if (poojaDate is not null)
        {
            return PoojaBookingStatus.Scheduled;
        }

        if (paidPaise >= pricePaise)
        {
            return PoojaBookingStatus.FullyPaid;
        }

        return paidPaise > 0 ? PoojaBookingStatus.AdvancePaid : current;
    }

    /// <summary>The balance reminder goes out from <paramref name="daysBefore"/> days before the pooja date.</summary>
    public static bool BalanceReminderDue(DateOnly poojaDate, DateOnly todayIst, int daysBefore) =>
        todayIst >= poojaDate.AddDays(-daysBefore) && todayIst <= poojaDate;
}
