using JyotishKalash.Application.Consultations;

namespace JyotishKalash.UnitTests.Consultations;

public sealed class SlotEngineTests
{
    private static readonly TimeZoneInfo Ist = TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata");
    private static readonly TimeSpan IstOffset = TimeSpan.FromMinutes(330);

    // Monday 2026-12-07 06:00 IST.
    private static readonly DateTimeOffset Now = new(2026, 12, 7, 6, 0, 0, IstOffset);
    private static readonly DateOnly Monday = new(2026, 12, 7);

    private static readonly SlotWindow[] EveryDay10To7 =
        [.. Enum.GetValues<DayOfWeek>().Select(d => new SlotWindow(d, new TimeOnly(10, 0), new TimeOnly(19, 0)))];

    private static SlotRequest Request(
        DateOnly? from = null,
        DateOnly? to = null,
        int duration = 30,
        IReadOnlyList<SlotWindow>? windows = null,
        IReadOnlyList<BusyRange>? blocked = null,
        IReadOnlyList<BusyRange>? booked = null,
        int buffer = 10,
        int minNotice = 2,
        int maxDays = 14,
        DateTimeOffset? now = null) =>
        new(from ?? Monday, to ?? Monday, duration, windows ?? EveryDay10To7, blocked ?? [], booked ?? [], buffer, minNotice, maxDays, now ?? Now, Ist);

    private static DateTimeOffset At(int hour, int minute = 0, DateOnly? date = null)
    {
        var d = date ?? Monday;
        return new DateTimeOffset(d.Year, d.Month, d.Day, hour, minute, 0, IstOffset);
    }

    private static List<string> Times(SlotRequest request, DateOnly? date = null) =>
        SlotEngine.Generate(request)[date ?? Monday].Select(s => s.Start.ToString("HH:mm", System.Globalization.CultureInfo.InvariantCulture)).ToList();

    [Fact]
    public void Steps_by_duration_plus_buffer_and_ends_inside_the_window()
    {
        var times = Times(Request());

        Assert.Equal(["10:00", "10:40", "11:20", "12:00", "12:40", "13:20", "14:00", "14:40", "15:20", "16:00", "16:40", "17:20", "18:00"], times);
    }

    [Fact]
    public void Slots_are_in_ist_and_last_the_duration()
    {
        var slot = SlotEngine.Generate(Request())[Monday][0];

        Assert.Equal(IstOffset, slot.Start.Offset);
        Assert.Equal(new DateTimeOffset(2026, 12, 7, 4, 30, 0, TimeSpan.Zero), slot.Start.ToUniversalTime());
        Assert.Equal(TimeSpan.FromMinutes(30), slot.End - slot.Start);
    }

    [Fact]
    public void Ist_has_no_dst_so_every_day_of_the_year_starts_at_the_same_utc_time()
    {
        var starts = Enumerable.Range(0, 366)
            .Select(i => SlotEngine.ToInstant(new DateOnly(2027, 1, 1).AddDays(i), new TimeOnly(10, 0), Ist).ToUniversalTime().TimeOfDay)
            .Distinct()
            .ToList();

        Assert.Equal([new TimeSpan(4, 30, 0)], starts);
    }

    [Fact]
    public void Minimum_notice_drops_slots_too_soon()
    {
        // 12:30 IST now, 2 h notice → first slot at or after 14:30.
        var times = Times(Request(now: At(12, 30)));

        Assert.Equal("14:40", times[0]);
        Assert.DoesNotContain("14:00", times);
    }

    [Fact]
    public void No_slots_in_the_past_or_beyond_max_days_ahead()
    {
        var days = SlotEngine.Generate(Request(from: Monday.AddDays(-3), to: Monday.AddDays(30), maxDays: 14));

        Assert.Equal(Monday, days.Keys.Min());
        Assert.Equal(Monday.AddDays(14), days.Keys.Max());
        Assert.Equal(15, days.Count);
    }

    [Fact]
    public void Day_without_windows_is_empty()
    {
        var weekdays = EveryDay10To7.Where(w => w.Day != DayOfWeek.Sunday).ToList();
        var sunday = Monday.AddDays(6);

        var days = SlotEngine.Generate(Request(to: sunday, windows: weekdays));

        Assert.Empty(days[sunday]);
        Assert.NotEmpty(days[Monday]);
    }

    [Fact]
    public void Several_windows_a_day()
    {
        SlotWindow[] split = [new(DayOfWeek.Monday, new(10, 0), new(11, 0)), new(DayOfWeek.Monday, new(16, 0), new(17, 0))];

        Assert.Equal(["10:00", "16:00"], Times(Request(windows: split)));
    }

    [Fact]
    public void Blocked_period_removes_overlapping_slots_without_buffer()
    {
        var times = Times(Request(blocked: [new BusyRange(At(12, 0), At(14, 0))]));

        Assert.Contains("11:20", times); // ends 11:50, before the block
        Assert.DoesNotContain("12:00", times);
        Assert.DoesNotContain("13:20", times);
        Assert.Contains("14:00", times); // starts exactly when the block ends
    }

    [Fact]
    public void Whole_blocked_day_has_no_slots()
    {
        var times = Times(Request(blocked: [new BusyRange(At(0, 0), At(0, 0, Monday.AddDays(1)))]));

        Assert.Empty(times);
    }

    [Fact]
    public void Booked_session_blocks_its_slot_and_keeps_the_buffer()
    {
        // A 60-minute session 11:00–12:00 (booked before a type change) with a 10-minute buffer blocks 10:50–12:10.
        var times = Times(Request(booked: [new BusyRange(At(11, 0), At(12, 0))]));

        Assert.Contains("10:00", times);
        Assert.DoesNotContain("10:40", times); // ends 11:10, inside the buffer
        Assert.DoesNotContain("11:20", times);
        Assert.DoesNotContain("12:00", times); // starts inside the buffer after
        Assert.Contains("12:40", times);
    }

    [Fact]
    public void Back_to_back_slots_stay_free_next_to_a_booking()
    {
        var times = Times(Request(booked: [new BusyRange(At(10, 40), At(11, 10))]));

        Assert.Equal(12, times.Count);
        Assert.Contains("10:00", times);
        Assert.Contains("11:20", times);
    }

    [Fact]
    public void Zero_buffer_packs_sessions()
    {
        var times = Times(Request(buffer: 0, windows: [new(DayOfWeek.Monday, new(10, 0), new(12, 0))]));

        Assert.Equal(["10:00", "10:30", "11:00", "11:30"], times);
    }

    [Fact]
    public void Is_available_only_for_generated_starts()
    {
        var request = Request();

        Assert.True(SlotEngine.IsAvailable(request, At(10, 40)));
        Assert.True(SlotEngine.IsAvailable(request, At(10, 40).ToUniversalTime()));
        Assert.False(SlotEngine.IsAvailable(request, At(10, 30))); // off the grid
        Assert.False(SlotEngine.IsAvailable(request, At(18, 40))); // would end after 19:00
        Assert.False(SlotEngine.IsAvailable(request with { Booked = [new BusyRange(At(10, 40), At(11, 10))] }, At(10, 40)));
    }
}
