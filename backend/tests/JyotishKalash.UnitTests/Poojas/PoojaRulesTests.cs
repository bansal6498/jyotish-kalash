using JyotishKalash.Application.Poojas;
using JyotishKalash.Domain.Poojas;

namespace JyotishKalash.UnitTests.Poojas;

public sealed class PoojaRulesTests
{
    [Theory]
    [InlineData(5100_00, 50, 2550_00)]
    [InlineData(2100_00, 30, 630_00)]
    [InlineData(1999_99, 50, 1000_00)] // 999.995 rounded up to whole rupees
    [InlineData(3333_00, 10, 334_00)] // 333.30 rounded up
    public void Advance_is_the_percentage_rounded_up_to_whole_rupees(long price, int percent, long expected) =>
        Assert.Equal(expected, PoojaRules.AdvanceAmount(price, percent));

    [Fact]
    public void Advance_always_leaves_a_balance_and_rejects_bad_percentages()
    {
        // 90% of ₹100.50 rounds up to ₹91, still below the price.
        Assert.True(PoojaRules.AdvanceAmount(100_50, 90) < 100_50);
        Assert.Throws<ArgumentOutOfRangeException>(() => PoojaRules.AdvanceAmount(1000_00, 5));
        Assert.Throws<ArgumentOutOfRangeException>(() => PoojaRules.AdvanceAmount(1000_00, 95));
    }

    [Fact]
    public void Advance_plus_balance_add_up_to_the_price()
    {
        foreach (var price in new long[] { 100_00, 1101_00, 2100_00, 5100_50, 11000_00 })
        {
            foreach (var percent in new[] { 10, 25, 33, 50, 90 })
            {
                var advance = PoojaRules.AdvanceAmount(price, percent);
                var balance = price - advance;
                Assert.True(advance > 0 && balance > 0, $"{price} @ {percent}%");
                Assert.Equal(price, advance + balance);
            }
        }
    }

    [Theory]
    [InlineData(5100_00, 20, 1020_00)]
    [InlineData(2550_00, 20, 510_00)]
    [InlineData(999_99, 20, 200_00)] // 199.998 → 200.00 (nearest paisa)
    [InlineData(5100_00, 0, 0)]
    [InlineData(5100_00, 100, 5100_00)]
    public void Cancellation_fee_is_a_share_of_what_was_paid(long paid, int percent, long expected) =>
        Assert.Equal(expected, PoojaRules.CancellationFee(paid, percent));

    [Fact]
    public void User_can_cancel_until_the_end_of_the_day_before_the_pooja()
    {
        var pooja = new DateOnly(2026, 12, 21);
        Assert.True(PoojaRules.UserCanCancel(PoojaBookingStatus.Scheduled, pooja, new DateOnly(2026, 12, 20)));
        Assert.False(PoojaRules.UserCanCancel(PoojaBookingStatus.Scheduled, pooja, pooja));
        Assert.False(PoojaRules.UserCanCancel(PoojaBookingStatus.Scheduled, pooja, new DateOnly(2026, 12, 22)));

        // No date yet: any time. Unpaid: always. Completed or closed: never.
        Assert.True(PoojaRules.UserCanCancel(PoojaBookingStatus.FullyPaid, null, new DateOnly(2027, 1, 1)));
        Assert.True(PoojaRules.UserCanCancel(PoojaBookingStatus.AdvancePaid, null, new DateOnly(2027, 1, 1)));
        Assert.True(PoojaRules.UserCanCancel(PoojaBookingStatus.PendingPayment, null, new DateOnly(2027, 1, 1)));
        Assert.False(PoojaRules.UserCanCancel(PoojaBookingStatus.Completed, pooja, new DateOnly(2026, 12, 1)));
        Assert.False(PoojaRules.UserCanCancel(PoojaBookingStatus.Refunded, null, new DateOnly(2026, 12, 1)));
        Assert.False(PoojaRules.UserCanCancel(PoojaBookingStatus.Expired, null, new DateOnly(2026, 12, 1)));
    }

    [Fact]
    public void Earliest_date_is_two_days_after_booking_and_never_in_the_past()
    {
        Assert.Equal(new DateOnly(2026, 12, 17), PoojaRules.EarliestDate(new DateOnly(2026, 12, 15), new DateOnly(2026, 12, 15), 2));
        Assert.Equal(new DateOnly(2026, 12, 30), PoojaRules.EarliestDate(new DateOnly(2026, 12, 15), new DateOnly(2026, 12, 30), 2));
    }

    [Fact]
    public void Status_after_payment_follows_the_amount_and_the_date()
    {
        Assert.Equal(PoojaBookingStatus.AdvancePaid, PoojaRules.StatusAfterPayment(PoojaBookingStatus.PendingPayment, 2550_00, 5100_00, null));
        Assert.Equal(PoojaBookingStatus.FullyPaid, PoojaRules.StatusAfterPayment(PoojaBookingStatus.AdvancePaid, 5100_00, 5100_00, null));
        Assert.Equal(PoojaBookingStatus.FullyPaid, PoojaRules.StatusAfterPayment(PoojaBookingStatus.Expired, 5100_00, 5100_00, null));
        Assert.Equal(PoojaBookingStatus.Scheduled, PoojaRules.StatusAfterPayment(PoojaBookingStatus.Scheduled, 5100_00, 5100_00, new DateOnly(2026, 12, 21)));
    }

    [Fact]
    public void Balance_reminder_window_opens_two_days_before()
    {
        var pooja = new DateOnly(2026, 12, 21);
        Assert.False(PoojaRules.BalanceReminderDue(pooja, new DateOnly(2026, 12, 18), 2));
        Assert.True(PoojaRules.BalanceReminderDue(pooja, new DateOnly(2026, 12, 19), 2));
        Assert.True(PoojaRules.BalanceReminderDue(pooja, pooja, 2));
        Assert.False(PoojaRules.BalanceReminderDue(pooja, new DateOnly(2026, 12, 22), 2));
    }
}
