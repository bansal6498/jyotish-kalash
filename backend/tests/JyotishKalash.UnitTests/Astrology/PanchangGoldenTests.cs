using System.Globalization;
using System.Text.Json;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Infrastructure.Astrology;
using Microsoft.Extensions.Options;

namespace JyotishKalash.UnitTests.Astrology;

/// <summary>
/// Reference Panchang (Astrology/panchang-golden.json) from drikpanchang.com pages the owner shared on 2026-12-02 (Lahiri).
/// Times are local "HH:mm" (or local date-time for end times) at the place, including historic offsets (1944 war time).
/// The comparison with VedAstro runs only when <c>VEDASTRO_API_KEY</c> is set (~35 calls per day/place).
/// </summary>
public sealed class PanchangGoldenTests
{
    /// <summary>Sunrise conventions (refraction, disc edge) and rounding differ between programs by a minute or two.</summary>
    private static readonly TimeSpan TimeTolerance = TimeSpan.FromMinutes(3);

    public sealed record GoldenPanchang(
        string Place,
        DateOnly Date,
        double Latitude,
        double Longitude,
        string TimeZoneId,
        string Sunrise,
        string Sunset,
        int Tithi,
        DateTime TithiEndsAt,
        Nakshatra Nakshatra,
        DateTime NakshatraEndsAt,
        Yoga Yoga,
        Karana Karana,
        Paksha Paksha,
        LunarMonth LunarMonth,
        bool IsAdhikaMonth,
        string[] RahuKaal,
        string[] Yamaganda,
        string[] Gulika,
        string[]? Abhijit);

    private static List<GoldenPanchang> Load() =>
        JsonSerializer.Deserialize<List<GoldenPanchang>>(
            File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Astrology", "panchang-golden.json")), AstroJson.Options) ?? [];

    [Fact]
    public void Golden_file_is_consistent()
    {
        var golden = Load();
        Assert.Equal(5, golden.Count);
        foreach (var g in golden)
        {
            Assert.Equal(g.Tithi <= 15 ? Paksha.Shukla : Paksha.Krishna, g.Paksha);
            // Rahu Kaal, Yamaganda and Gulika are each 1/8 of the day; check the reference against its own sunrise/sunset.
            var eighth = (Time(g.Sunset) - Time(g.Sunrise)) / 8;
            foreach (var window in new[] { g.RahuKaal, g.Yamaganda, g.Gulika })
            {
                Assert.True(Near(Time(window[1]) - Time(window[0]), eighth, TimeSpan.FromMinutes(1.5)), $"{g.Place}: window {window[0]}–{window[1]} is not 1/8 day");
            }
        }
    }

    [Fact]
    public async Task VedAstro_matches_the_reference_panchang()
    {
        var key = Environment.GetEnvironmentVariable("VEDASTRO_API_KEY");
        if (string.IsNullOrEmpty(key))
        {
            Assert.Skip("Needs VEDASTRO_API_KEY (calls the live VedAstro API).");
        }

        using var http = new HttpClient { BaseAddress = new Uri("https://vedastro.zaishi.net/api/"), Timeout = TimeSpan.FromSeconds(30) };
        http.DefaultRequestHeaders.Add("x-api-key", key);
        var provider = new VedAstroProvider(new VedAstroClient(http), Options.Create(new AstrologyOptions()));

        var failures = new List<string>();
        foreach (var g in Load())
        {
            var p = (await provider.GetPanchangAsync(g.Date, new PlaceInput(g.Latitude, g.Longitude, g.TimeZoneId), TestContext.Current.CancellationToken)).Result;
            failures.AddRange(Compare(g, p).Select(f => $"{g.Place} {g.Date:O}: {f}"));
        }

        Assert.True(failures.Count == 0, string.Join(Environment.NewLine, failures));
    }

    private static IEnumerable<string> Compare(GoldenPanchang g, PanchangResult p)
    {
        var day = g.Date.ToDateTime(TimeOnly.MinValue);
        DateTime Local(DateTimeOffset t) => t.DateTime; // provider times carry the place's offset
        DateTime At(string hhmm) => day + Time(hhmm);
        static string F(DateTime t) => t.ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture);

        IEnumerable<string> Check(string what, DateTime expected, DateTimeOffset? actual)
        {
            if (actual is null)
            {
                yield return $"{what} expected {F(expected)}, got none";
            }
            else if (!Near(Local(actual.Value) - expected, TimeSpan.Zero, TimeTolerance))
            {
                yield return $"{what} expected {F(expected)}, got {F(Local(actual.Value))}";
            }
        }

        foreach (var f in Check("sunrise", At(g.Sunrise), p.Sunrise)) yield return f;
        foreach (var f in Check("sunset", At(g.Sunset), p.Sunset)) yield return f;
        if (p.Tithi.Number != g.Tithi) yield return $"tithi expected {g.Tithi}, got {p.Tithi.Number}";
        foreach (var f in Check("tithi end", g.TithiEndsAt, p.Tithi.EndsAt)) yield return f;
        if (p.Nakshatra.Nakshatra != g.Nakshatra) yield return $"nakshatra expected {g.Nakshatra}, got {p.Nakshatra.Nakshatra}";
        foreach (var f in Check("nakshatra end", g.NakshatraEndsAt, p.Nakshatra.EndsAt)) yield return f;
        if (p.Yoga != g.Yoga) yield return $"yoga expected {g.Yoga}, got {p.Yoga}";
        if (p.Karana != g.Karana) yield return $"karana expected {g.Karana}, got {p.Karana}";
        if (p.Paksha != g.Paksha) yield return $"paksha expected {g.Paksha}, got {p.Paksha}";
        if (p.LunarMonth != g.LunarMonth || p.IsAdhikaMonth != g.IsAdhikaMonth)
            yield return $"month expected {g.LunarMonth}{(g.IsAdhikaMonth ? " (adhika)" : "")}, got {p.LunarMonth}{(p.IsAdhikaMonth ? " (adhika)" : "")}";
        if (p.Vara != g.Date.DayOfWeek) yield return $"vara expected {g.Date.DayOfWeek}, got {p.Vara}";
        foreach (var (name, window, actual) in new[] { ("rahu kaal", g.RahuKaal, p.RahuKaal), ("yamaganda", g.Yamaganda, p.Yamaganda), ("gulika", g.Gulika, p.Gulika) })
        {
            foreach (var f in Check($"{name} start", At(window[0]), actual.Start)) yield return f;
            foreach (var f in Check($"{name} end", At(window[1]), actual.End)) yield return f;
        }

        if (g.Abhijit is null && p.Abhijit is not null)
        {
            yield return $"abhijit expected none, got {F(Local(p.Abhijit.Start))}–{F(Local(p.Abhijit.End))}";
        }
    }

    private static TimeSpan Time(string hhmm) => TimeSpan.ParseExact(hhmm, @"hh\:mm", CultureInfo.InvariantCulture);

    private static bool Near(TimeSpan a, TimeSpan b, TimeSpan tolerance) => (a - b).Duration() <= tolerance;
}
