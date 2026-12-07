namespace JyotishKalash.Application.Consultations;

/// <summary>A working window on a weekday, in the home time zone.</summary>
public sealed record SlotWindow(DayOfWeek Day, TimeOnly Start, TimeOnly End);

/// <summary>A time range that slots must keep clear of.</summary>
public sealed record BusyRange(DateTimeOffset Start, DateTimeOffset End);

/// <summary>Everything the slot engine needs. Times are absolute; <see cref="Zone"/> turns windows and dates into instants.</summary>
/// <param name="From">First local date (inclusive).</param>
/// <param name="To">Last local date (inclusive).</param>
/// <param name="DurationMinutes">Session length.</param>
/// <param name="Windows">Active weekly windows.</param>
/// <param name="Blocked">Blocked periods (no buffer applied).</param>
/// <param name="Booked">Sessions already taken, including live holds (buffer applied on both sides).</param>
/// <param name="BufferMinutes">Gap kept between sessions.</param>
/// <param name="MinNoticeHours">A slot must start at least this far from <paramref name="Now"/>.</param>
/// <param name="MaxDaysAhead">Last bookable local date is today + this.</param>
/// <param name="Now">Current instant.</param>
/// <param name="Zone">Home time zone (IST).</param>
public sealed record SlotRequest(
    DateOnly From,
    DateOnly To,
    int DurationMinutes,
    IReadOnlyList<SlotWindow> Windows,
    IReadOnlyList<BusyRange> Blocked,
    IReadOnlyList<BusyRange> Booked,
    int BufferMinutes,
    int MinNoticeHours,
    int MaxDaysAhead,
    DateTimeOffset Now,
    TimeZoneInfo Zone);

/// <summary>A free slot, with times in the home zone's offset.</summary>
public sealed record Slot(DateTimeOffset Start, DateTimeOffset End);

/// <summary>
/// Turns weekly windows into bookable slots. Within each window slots start at the window start and step by
/// duration + buffer (10:00, 10:40, 11:20 … for 30 min + 10 min); a slot must end inside its window. A slot is dropped
/// when it overlaps a blocked period, comes within the buffer of a booked session, starts before now + minimum notice,
/// or falls after the last bookable day.
/// </summary>
public static class SlotEngine
{
    public static IReadOnlyDictionary<DateOnly, IReadOnlyList<Slot>> Generate(SlotRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (request.DurationMinutes <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(request), "Duration must be positive.");
        }

        var today = LocalDate(request.Now, request.Zone);
        var first = request.From < today ? today : request.From;
        var last = today.AddDays(request.MaxDaysAhead);
        if (request.To < last)
        {
            last = request.To;
        }

        var duration = TimeSpan.FromMinutes(request.DurationMinutes);
        var buffer = TimeSpan.FromMinutes(Math.Max(0, request.BufferMinutes));
        var earliest = request.Now.AddHours(request.MinNoticeHours);
        var result = new SortedDictionary<DateOnly, IReadOnlyList<Slot>>();

        for (var date = first; date <= last; date = date.AddDays(1))
        {
            var starts = new SortedSet<DateTimeOffset>();
            foreach (var window in request.Windows.Where(w => w.Day == date.DayOfWeek && w.End > w.Start))
            {
                var windowEnd = ToInstant(date, window.End, request.Zone);
                for (var start = ToInstant(date, window.Start, request.Zone); start + duration <= windowEnd; start += duration + buffer)
                {
                    var end = start + duration;
                    if (start >= earliest
                        && !request.Blocked.Any(b => start < b.End && b.Start < end)
                        && !request.Booked.Any(b => start < b.End + buffer && b.Start - buffer < end))
                    {
                        starts.Add(start);
                    }
                }
            }

            result[date] = starts.Select(s => new Slot(ToZone(s, request.Zone), ToZone(s + duration, request.Zone))).ToList();
        }

        return result;
    }

    /// <summary>True if <paramref name="start"/> is one of the generated slots for its day.</summary>
    public static bool IsAvailable(SlotRequest request, DateTimeOffset start)
    {
        ArgumentNullException.ThrowIfNull(request);
        var date = LocalDate(start, request.Zone);
        var slots = Generate(request with { From = date, To = date });
        return slots.TryGetValue(date, out var day) && day.Any(s => s.Start == start);
    }

    public static DateOnly LocalDate(DateTimeOffset instant, TimeZoneInfo zone) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(instant, zone).DateTime);

    public static DateTimeOffset ToInstant(DateOnly date, TimeOnly time, TimeZoneInfo zone)
    {
        ArgumentNullException.ThrowIfNull(zone);
        var local = date.ToDateTime(time, DateTimeKind.Unspecified);
        return new DateTimeOffset(local, zone.GetUtcOffset(local));
    }

    public static DateTimeOffset ToZone(DateTimeOffset instant, TimeZoneInfo zone) => TimeZoneInfo.ConvertTime(instant, zone);
}
