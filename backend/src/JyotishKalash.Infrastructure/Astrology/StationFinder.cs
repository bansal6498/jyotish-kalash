using System.Collections.Concurrent;
using JyotishKalash.Application.Astrology;

namespace JyotishKalash.Infrastructure.Astrology;

/// <summary>Finds where a planet's speed changes sign (retrograde/direct stations).</summary>
public static class StationFinder
{
    private const int MaxIterations = 30;

    /// <summary>
    /// Samples the speed every <paramref name="step"/> and refines each sign change by regula falsi (Illinois) until
    /// successive estimates are within <paramref name="tolerance"/>. The step must be shorter than the shortest retrograde
    /// or direct spell (Saturn: ~4.5 months retrograde, ~8 direct).
    /// </summary>
    public static async Task<StationSearch> FindAsync(
        DateTimeOffset from,
        DateTimeOffset to,
        TimeSpan step,
        TimeSpan tolerance,
        Func<DateTimeOffset, Task<double>> speedAt)
    {
        ArgumentNullException.ThrowIfNull(speedAt);
        ArgumentOutOfRangeException.ThrowIfLessThanOrEqual(step, TimeSpan.Zero);
        ArgumentOutOfRangeException.ThrowIfLessThanOrEqual(to, from);

        var probes = new ConcurrentBag<(DateTimeOffset Time, double Speed)>();
        async Task<double> Probe(DateTimeOffset t)
        {
            var speed = await speedAt(t);
            probes.Add((t, speed));
            return speed;
        }

        var times = new List<DateTimeOffset>();
        for (var t = from; t < to; t += step)
        {
            times.Add(t);
        }

        times.Add(to);
        var speeds = await Task.WhenAll(times.Select(Probe));

        var brackets = Enumerable.Range(0, times.Count - 1).Where(i => speeds[i] < 0 != speeds[i + 1] < 0).ToList();
        var found = await Task.WhenAll(brackets.Select(i => RefineAsync(times[i], speeds[i], times[i + 1], speeds[i + 1], tolerance, Probe)));
        var stations = brackets.Select((i, k) => new PlanetStation(found[k], speeds[i + 1] < 0)).ToList();
        return new StationSearch(speeds[0] < 0, stations, probes.OrderBy(p => p.Time).ToList());
    }

    private static async Task<DateTimeOffset> RefineAsync(
        DateTimeOffset a,
        double fa,
        DateTimeOffset b,
        double fb,
        TimeSpan tolerance,
        Func<DateTimeOffset, Task<double>> speedAt)
    {
        var estimate = a + ((b - a) / 2);
        var side = 0;
        for (var i = 0; i < MaxIterations && b - a > tolerance; i++)
        {
            var next = a + ((b - a) * (fa / (fa - fb)));
            // Keep the probe strictly inside and on the minute grid VedAstro accepts.
            next = Clamp(TrimToMinute(next), a.AddMinutes(1), b.AddMinutes(-1));
            var done = (next - estimate).Duration() < tolerance / 2;
            estimate = next;
            if (done)
            {
                break;
            }

            var fn = await speedAt(next);
            if (fn < 0 == fb < 0)
            {
                b = next;
                fb = fn;
                if (side == -1)
                {
                    fa /= 2;
                }

                side = -1;
            }
            else
            {
                a = next;
                fa = fn;
                if (side == 1)
                {
                    fb /= 2;
                }

                side = 1;
            }
        }

        return b - a <= tolerance ? TrimToMinute(a + ((b - a) / 2)) : estimate;
    }

    private static DateTimeOffset TrimToMinute(DateTimeOffset t) => new(t.Ticks - (t.Ticks % TimeSpan.TicksPerMinute), t.Offset);

    private static DateTimeOffset Clamp(DateTimeOffset t, DateTimeOffset min, DateTimeOffset max) =>
        min > max ? min + ((max - min) / 2) : t < min ? min : t > max ? max : t;
}

/// <summary>Result of <see cref="StationFinder.FindAsync"/>.</summary>
/// <param name="StartRetrograde">Retrograde at the range start.</param>
/// <param name="Stations">Stations found, oldest first.</param>
/// <param name="Probes">Every speed probe, for the raw record.</param>
public sealed record StationSearch(bool StartRetrograde, IReadOnlyList<PlanetStation> Stations, IReadOnlyList<(DateTimeOffset Time, double Speed)> Probes);
