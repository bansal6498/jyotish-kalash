namespace JyotishKalash.Infrastructure.Astrology;

/// <summary>Finds when a stepwise value (tithi number, …) first changes, to the minute, probing several times in parallel per round.</summary>
public static class ChangeFinder
{
    /// <summary>
    /// First minute in (<paramref name="from"/>, <paramref name="to"/>] at which <paramref name="valueAt"/> differs from its value at
    /// <paramref name="from"/> (<paramref name="initial"/>). Returns null if it never changes in the window.
    /// </summary>
    public static async Task<DateTimeOffset?> FindFirstChangeAsync(
        DateTimeOffset from,
        DateTimeOffset to,
        int initial,
        Func<DateTimeOffset, Task<int>> valueAt,
        int probesPerRound = 7)
    {
        ArgumentNullException.ThrowIfNull(valueAt);
        ArgumentOutOfRangeException.ThrowIfLessThan(probesPerRound, 1);

        // Work in whole minutes from "from": lo is known unchanged, hi is known changed.
        long lo = 0;
        var span = (long)Math.Ceiling((to - from).TotalMinutes);
        if (await valueAt(from.AddMinutes(span)) == initial)
        {
            return null;
        }

        var hi = span;
        while (hi - lo > 1)
        {
            var step = Math.Max(1, (hi - lo) / (probesPerRound + 1));
            var points = new List<long>();
            for (var p = lo + step; p < hi && points.Count < probesPerRound; p += step)
            {
                points.Add(p);
            }

            var values = await Task.WhenAll(points.Select(p => valueAt(from.AddMinutes(p))));
            var firstChanged = Array.FindIndex(values, v => v != initial);
            if (firstChanged < 0)
            {
                lo = points[^1];
            }
            else
            {
                hi = points[firstChanged];
                lo = firstChanged == 0 ? lo : points[firstChanged - 1];
            }
        }

        return from.AddMinutes(hi);
    }
}
