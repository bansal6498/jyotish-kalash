using System.Globalization;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Application.Horoscopes;

/// <summary>
/// Builds the 12 fact sheets of a day, month or year from stored sky snapshots (fetching missing dates within the
/// provider's budget) and, for a day, the Panchang at the reference place.
/// </summary>
public sealed partial class FactSheetService(
    SkyDataService sky,
    PanchangService panchang,
    IAstrologyProvider provider,
    IOptions<HoroscopeOptions> options,
    ILogger<FactSheetService> logger)
{
    /// <summary>Distance (degrees) of the Sun from a node at a weekly sample below which a lunation is narrowed to the day.</summary>
    private const double EclipseSearchMargin = 25;

    private HoroscopeOptions Options => options.Value;

    private TimeZoneInfo Zone => TimeZoneInfo.FindSystemTimeZoneById(Options.TimeZoneId);

    public GocharaRules Rules { get; } = GocharaRules.Default;

    /// <summary>"New Delhi (28.6139, 77.2090), positions at 06:00 Asia/Kolkata, LAHIRI".</summary>
    public string ReferencePlace => string.Create(
        CultureInfo.InvariantCulture,
        $"{Options.ReferenceName} ({Options.ReferenceLatitude:0.0000}, {Options.ReferenceLongitude:0.0000}), positions at {Options.SnapshotTime} {Options.TimeZoneId}, {provider.Settings.Ayanamsa}");

    /// <summary>Fact sheets for the period starting at <paramref name="start"/>.</summary>
    /// <exception cref="SkyDataMissingException">A needed date could not be fetched.</exception>
    public Task<IReadOnlyList<HoroscopeFactSheet>> BuildAsync(HoroscopePeriod period, DateOnly start, CancellationToken cancellationToken) => period switch
    {
        HoroscopePeriod.Daily => DailyAsync(start, cancellationToken),
        HoroscopePeriod.Monthly => MonthlyAsync(HoroscopePeriods.Start(period, start), cancellationToken),
        HoroscopePeriod.Yearly => YearlyAsync(HoroscopePeriods.Start(period, start), cancellationToken),
        _ => throw new ArgumentOutOfRangeException(nameof(period)),
    };

    /// <summary>Dates a period needs from the provider (for an overnight prefetch).</summary>
    public async Task<IReadOnlyList<DateOnly>> MissingDatesAsync(HoroscopePeriod period, DateOnly start, CancellationToken cancellationToken)
    {
        var (from, to) = period switch
        {
            HoroscopePeriod.Daily => (start.AddDays(-1), start.AddDays(1)),
            HoroscopePeriod.Monthly => (start.AddDays(-1), start.AddMonths(1)),
            _ => (start, start), // yearly sampling decides as it goes
        };
        return await sky.MissingDatesAsync(from, to, cancellationToken);
    }

    private async Task<IReadOnlyList<HoroscopeFactSheet>> DailyAsync(DateOnly date, CancellationToken cancellationToken)
    {
        // The day before and after are needed to date changes that happen between the 06:00 positions.
        var snapshots = await sky.GetRangeAsync(date.AddDays(-1), date.AddDays(1), cancellationToken);
        var today = snapshots.First(s => s.Date == date);
        var events = SkyEventDetector.Detect(snapshots, Zone);
        var (dayPanchang, moonNakshatra) = await PanchangAsync(today, cancellationToken);
        return GocharaEngine.Rashis
            .Select(r => GocharaEngine.Daily(r, today, events, dayPanchang, moonNakshatra, Rules, ReferencePlace))
            .ToList();
    }

    private async Task<IReadOnlyList<HoroscopeFactSheet>> MonthlyAsync(DateOnly start, CancellationToken cancellationToken)
    {
        var end = start.AddMonths(1).AddDays(-1);
        var snapshots = await sky.GetRangeAsync(start.AddDays(-1), end.AddDays(1), cancellationToken);
        var events = SkyEventDetector.Detect(snapshots, Zone);
        var first = snapshots.First(s => s.Date == start);
        var inMonth = snapshots.Where(s => s.Date >= start && s.Date <= end).ToList();
        return GocharaEngine.Rashis
            .Select(r => GocharaEngine.Period(r, HoroscopePeriod.Monthly, start, end, first, inMonth, events, Rules, ReferencePlace))
            .ToList();
    }

    /// <summary>
    /// Weekly samples find Jupiter, Saturn and Rahu/Ketu sign changes and the lunations near a node; each one is then
    /// narrowed to the day with the daily snapshots of that week.
    /// </summary>
    private async Task<IReadOnlyList<HoroscopeFactSheet>> YearlyAsync(DateOnly start, CancellationToken cancellationToken)
    {
        var end = start.AddYears(1).AddDays(-1);
        var samples = await sky.GetDatesAsync(SkyDataService.Dates(start.AddDays(-7), end.AddDays(7), 7), cancellationToken);
        var coarse = new List<(SkySnapshot A, SkySnapshot B)>();
        for (var i = 1; i < samples.Count; i++)
        {
            var (a, b) = (samples[i - 1], samples[i]);
            var changes = SkyEventDetector.Between(a, b, Zone, GocharaEngine.YearlyGrahas, lunations: false).Any(e => e.Kind == SkyEventKind.SignChange);
            var nearNode = SkyEventDetector.Between(a, b, Zone, new HashSet<Planet>(), lunations: true).Any() && (NearNode(a) || NearNode(b));
            if (changes || nearNode)
            {
                coarse.Add((a, b));
            }
        }

        var events = new List<SkyEvent>();
        foreach (var (a, b) in coarse)
        {
            var week = await sky.GetRangeAsync(a.Date, b.Date, cancellationToken);
            events.AddRange(SkyEventDetector.Detect(week, Zone, GocharaEngine.YearlyGrahas));
        }

        LogYearlyNarrowed(start.Year, coarse.Count, events.Count);
        var unique = events.DistinctBy(e => (e.Kind, e.Graha, e.Date, e.Sign)).OrderBy(e => e.Moment).ToList();
        var first = await sky.GetAsync(start, cancellationToken);
        var inYear = samples.Where(s => s.Date >= start && s.Date <= end).ToList();
        return GocharaEngine.Rashis
            .Select(r => GocharaEngine.Period(r, HoroscopePeriod.Yearly, start, end, first, inYear, unique, Rules, ReferencePlace))
            .ToList();
    }

    private static bool NearNode(SkySnapshot s)
    {
        var sun = s[Planet.Sun].Longitude;
        var rahu = s[Planet.Rahu].Longitude;
        return Math.Min(SkyEventDetector.Distance(sun, rahu), SkyEventDetector.Distance(sun, rahu + 180)) < EclipseSearchMargin;
    }

    /// <summary>Panchang at sunrise from the cached Panchang; when that fails, tithi and paksha from the 06:00 positions.</summary>
    private async Task<(DayPanchang Panchang, Nakshatra MoonNakshatra)> PanchangAsync(SkySnapshot today, CancellationToken cancellationToken)
    {
        try
        {
            var response = await panchang.GetAsync(
                new PanchangQuery { Date = today.Date, Lat = Options.ReferenceLatitude, Long = Options.ReferenceLongitude, Tz = Options.TimeZoneId },
                cancellationToken);
            var p = response.Panchang;
            return (new DayPanchang(p.Vara, p.Tithi.Number, p.Paksha, p.Yoga, p.Karana, true), p.Nakshatra.Nakshatra);
        }
        catch (AstrologyUnavailableException ex)
        {
            LogPanchangFallback(ex, today.Date);
            var elongation = (((today[Planet.Moon].Longitude - today[Planet.Sun].Longitude) % 360) + 360) % 360;
            var tithi = Math.Min(30, (int)(elongation / 12) + 1);
            return (new DayPanchang(today.Date.DayOfWeek, tithi, tithi <= 15 ? Paksha.Shukla : Paksha.Krishna, null, null, false), today[Planet.Moon].Nakshatra);
        }
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Yearly {Year}: {Weeks} week(s) narrowed to the day, {Events} event(s)")]
    private partial void LogYearlyNarrowed(int year, int weeks, int events);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Panchang for {Date} unavailable; tithi taken from the 06:00 positions")]
    private partial void LogPanchangFallback(Exception exception, DateOnly date);
}
