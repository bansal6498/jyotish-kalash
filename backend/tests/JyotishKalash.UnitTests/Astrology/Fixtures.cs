using System.Text.Json;
using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.UnitTests.Astrology;

/// <summary>
/// Real VedAstro responses saved on 2026-12-02 (Ayanamsa LAHIRI). Birth sample: 16/10/1918 14:20 +05:30, Bangalore
/// (12.9716, 77.5946) — VedAstro's own documentation example. Panchang sample: Delhi (28.6139, 77.209), 02/12/2026.
/// </summary>
internal static class Fixtures
{
    public static JsonElement Payload(string file, string method)
    {
        using var doc = JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Astrology", "Fixtures", file + ".json")));
        return doc.RootElement.GetProperty("Payload").GetProperty(method).Clone();
    }

    public static Dictionary<Planet, JsonElement> Planets() =>
        Enum.GetValues<Planet>().ToDictionary(p => p, p => Payload($"AllPlanetData-{p}", "AllPlanetData"));
}
