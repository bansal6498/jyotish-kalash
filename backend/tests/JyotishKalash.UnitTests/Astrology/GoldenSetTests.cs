using System.Text.Json;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Domain.Common;
using JyotishKalash.Infrastructure.Astrology;
using Microsoft.Extensions.Options;

namespace JyotishKalash.UnitTests.Astrology;

/// <summary>
/// Golden set: charts checked by the astrologer (Astrology/golden-set.json). Calls the real VedAstro API, so it runs only
/// when <c>VEDASTRO_API_KEY</c> is set and the file has entries; otherwise it is skipped.
/// </summary>
public sealed class GoldenSetTests
{
    public sealed record GoldenChart(
        string Name,
        DateOnly BirthDate,
        TimeOnly BirthTime,
        double Latitude,
        double Longitude,
        string TimeZoneId,
        ZodiacSign Lagna,
        ZodiacSign MoonSign,
        Nakshatra Nakshatra,
        int Pada,
        DateOnly CheckDate,
        Planet MahaDasha,
        Planet AntarDasha);

    [Fact]
    public async Task Mapped_charts_match_the_golden_set()
    {
        var key = Environment.GetEnvironmentVariable("VEDASTRO_API_KEY");
        var golden = JsonSerializer.Deserialize<List<GoldenChart>>(
            await File.ReadAllTextAsync(Path.Combine(AppContext.BaseDirectory, "Astrology", "golden-set.json"), TestContext.Current.CancellationToken),
            AstroJson.Options) ?? [];
        if (string.IsNullOrEmpty(key) || golden.Count == 0)
        {
            Assert.Skip("Needs VEDASTRO_API_KEY and entries in Astrology/golden-set.json.");
        }

        using var http = new HttpClient { BaseAddress = new Uri("https://vedastro.zaishi.net/api/"), Timeout = TimeSpan.FromSeconds(30) };
        http.DefaultRequestHeaders.Add("x-api-key", key);
        var provider = new VedAstroProvider(new VedAstroClient(http), Options.Create(new AstrologyOptions()));

        var failures = new List<string>();
        foreach (var g in golden)
        {
            var input = new BirthInput(g.Name, Gender.Other, g.BirthDate, g.BirthTime, "golden", g.Latitude, g.Longitude, g.TimeZoneId);
            var chart = (await provider.GetChartAsync(input, TestContext.Current.CancellationToken)).Result;
            var at = new DateTimeOffset(g.CheckDate.ToDateTime(new TimeOnly(12, 0)), TimeSpan.Zero);
            var maha = chart.Dasha.Single(d => d.Start <= at && at < d.End);
            var antar = maha.SubPeriods.Single(d => d.Start <= at && at < d.End);

            var actual = (chart.Lagna.Sign, chart.MoonSign, chart.MoonNakshatra, chart.MoonPada, maha.Lord, antar.Lord);
            var expected = (g.Lagna, g.MoonSign, g.Nakshatra, g.Pada, g.MahaDasha, g.AntarDasha);
            if (actual != expected)
            {
                failures.Add($"{g.Name}: expected {expected}, got {actual}");
            }
        }

        Assert.True(failures.Count == 0, string.Join(Environment.NewLine, failures));
    }
}
