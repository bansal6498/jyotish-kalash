using System.Globalization;
using System.Text;
using FluentValidation;
using Microsoft.EntityFrameworkCore;
using JyotishKalash.Application.Common;

namespace JyotishKalash.Application.Places;

/// <param name="Q">Place name prefix, at least 2 characters. Add a comma to narrow by district or state, e.g. "kanpur, uttar".</param>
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
/// <param name="DisplayName">"Name, District, State" for showing in a list and saving as the birth place name.</param>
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

/// <summary>Prefix search over the seeded GeoNames India places. Bigger places rank first.</summary>
public sealed class PlaceSearchService(IAppDbContext db)
{
    private static readonly Dictionary<string, string> Countries = new(StringComparer.Ordinal) { ["IN"] = "India" };

    public async Task<IReadOnlyList<PlaceDto>> SearchAsync(PlaceSearchQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var parts = (query.Q ?? string.Empty).Split(',', 2);
        var name = Normalise(parts[0]);
        var area = parts.Length > 1 ? Normalise(parts[1]) : string.Empty;

        var places = db.Places.AsNoTracking().Where(p => p.AsciiName.StartsWith(name));
        if (area.Length > 0)
        {
            places = places.Where(p => p.District!.StartsWith(area) || p.State!.StartsWith(area));
        }

        var rows = await places
            // Exact name matches first, then administrative seats and larger places.
            .OrderByDescending(p => p.AsciiName == name)
            .ThenByDescending(p => p.FeatureCode == "PPLC" || p.FeatureCode.StartsWith("PPLA"))
            .ThenByDescending(p => p.Population)
            .ThenBy(p => p.AsciiName)
            .Take(query.Limit)
            .ToListAsync(cancellationToken);

        return rows.Select(p =>
        {
            var country = Countries.GetValueOrDefault(p.CountryCode, p.CountryCode);
            var display = string.Join(", ", new[] { p.AsciiName, p.District, p.State }
                .Where(s => !string.IsNullOrEmpty(s))
                .Distinct(StringComparer.OrdinalIgnoreCase));
            return new PlaceDto(p.Id, p.AsciiName, p.District, p.State, country, p.Latitude, p.Longitude, p.TimeZoneId, display);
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
