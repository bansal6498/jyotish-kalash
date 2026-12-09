using System.Globalization;
using System.Text;
using FluentValidation;
using Microsoft.EntityFrameworkCore;
using JyotishKalash.Application.Common;

namespace JyotishKalash.Application.Places;

/// <param name="Q">Place name prefix, at least 2 characters. Add a comma to narrow by district, state or country, e.g. "kanpur, uttar" or "london, united kingdom".</param>
/// <param name="Limit">Max results, 1–50 (default 20).</param>
public sealed record PlaceSearchQuery(string? Q, int Limit = 20);

/// <summary>A birth-place candidate.</summary>
/// <param name="Id">GeoNames id.</param>
/// <param name="Name">Place name.</param>
/// <param name="District">District, when known.</param>
/// <param name="State">State or union territory.</param>
/// <param name="Country">Country name.</param>
/// <param name="Latitude">Latitude.</param>
/// <param name="Longitude">Longitude.</param>
/// <param name="TimeZoneId">IANA time zone, e.g. Asia/Kolkata.</param>
/// <param name="DisplayName">"Name, District, State" (plus ", Country" outside India) for showing in a list and saving as the birth place name.</param>
public sealed record PlaceDto(int Id, string Name, string? District, string? State, string Country, double Latitude, double Longitude, string TimeZoneId, string DisplayName);

public sealed class PlaceSearchQueryValidator : AbstractValidator<PlaceSearchQuery>
{
    public PlaceSearchQueryValidator()
    {
        RuleFor(x => x.Q).NotEmpty().MaximumLength(100)
            .Must(q => PlaceSearchService.Normalise(q?.Split(',')[0]).Length >= 2)
            .WithMessage("Enter at least 2 letters of the place name.");
        RuleFor(x => x.Limit).InclusiveBetween(1, 50);
    }
}

/// <summary>Prefix search over the seeded GeoNames places (India + world). Bigger places rank first.</summary>
public sealed class PlaceSearchService(IAppDbContext db)
{
    private const string India = "IN";
    private const long MajorCityPopulation = 100_000;

    /// <summary>Everyday country names that are not a prefix of the GeoNames name.</summary>
    private static readonly Dictionary<string, string> CountryAliases = new(StringComparer.OrdinalIgnoreCase)
    {
        ["usa"] = "US",
        ["america"] = "US",
        ["uk"] = "GB",
        ["britain"] = "GB",
        ["great britain"] = "GB",
        ["uae"] = "AE",
        ["holland"] = "NL",
    };

    public async Task<IReadOnlyList<PlaceDto>> SearchAsync(PlaceSearchQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var parts = (query.Q ?? string.Empty).Split(',', 2);
        var name = Normalise(parts[0]);
        var area = parts.Length > 1 ? Normalise(parts[1]) : string.Empty;

        var places = db.Places.AsNoTracking().Where(p => p.AsciiName.StartsWith(name));
        if (area.Length > 0)
        {
            // A 2-letter area also matches the country code ("us", "ae").
            var code = CountryAliases.GetValueOrDefault(area) ?? (area.Length == 2 ? area.ToUpperInvariant() : null);
            places = places.Where(p =>
                p.District!.StartsWith(area) || p.State!.StartsWith(area) || p.Country.StartsWith(area) || p.CountryCode == code);
        }

        var rows = await places
            // Exact name matches first, then major places, then larger ones. Major: capitals, seats down to Indian
            // sub-districts but only states and districts abroad (where small communes are seats too), and big cities.
            .OrderByDescending(p => p.AsciiName == name)
            .ThenByDescending(p => p.FeatureCode == "PPLC"
                || (p.CountryCode == India ? p.FeatureCode.StartsWith("PPLA") : p.FeatureCode == "PPLA" || p.FeatureCode == "PPLA2")
                || p.Population >= MajorCityPopulation)
            .ThenByDescending(p => p.Population)
            .ThenBy(p => p.AsciiName)
            .Take(query.Limit)
            .ToListAsync(cancellationToken);

        return rows.Select(p =>
        {
            // India is the home market: its places read "Kanpur, Kanpur Nagar, Uttar Pradesh" as before.
            var country = p.CountryCode == India ? null : p.Country;
            var display = string.Join(", ", new[] { p.AsciiName, p.District, p.State, country }
                .Where(s => !string.IsNullOrEmpty(s))
                .Distinct(StringComparer.OrdinalIgnoreCase));
            return new PlaceDto(p.Id, p.AsciiName, p.District, p.State, p.Country, p.Latitude, p.Longitude, p.TimeZoneId, display);
        }).ToList();
    }

    /// <summary>Trims, collapses spaces and strips diacritics so "Kānpur " matches "Kanpur".</summary>
    public static string Normalise(string? input)
    {
        if (string.IsNullOrWhiteSpace(input))
        {
            return string.Empty;
        }

        var decomposed = input.Trim().Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(decomposed.Length);
        var lastWasSpace = false;
        foreach (var c in decomposed)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark)
            {
                continue;
            }

            var isSpace = char.IsWhiteSpace(c);
            if (isSpace && lastWasSpace)
            {
                continue;
            }

            // LIKE wildcards are escaped by EF for StartsWith, but drop them anyway: no place name contains them.
            if (c is '%' or '_' or '[')
            {
                continue;
            }

            sb.Append(isSpace ? ' ' : c);
            lastWasSpace = isSpace;
        }

        return sb.ToString().Normalize(NormalizationForm.FormC);
    }
}
