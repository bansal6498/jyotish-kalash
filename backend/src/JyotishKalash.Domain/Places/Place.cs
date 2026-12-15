namespace JyotishKalash.Domain.Places;

/// <summary>A populated place, seeded from GeoNames (CC BY 4.0): every Indian place plus world places of 1000+ people.</summary>
public sealed class Place
{
    /// <summary>GeoNames id.</summary>
    public int Id { get; set; }

    public required string Name { get; set; }

    /// <summary>Name without diacritics; used for search and display.</summary>
    public required string AsciiName { get; set; }

    public string? District { get; set; }

    public string? State { get; set; }

    /// <summary>ISO 3166 alpha-2 code, e.g. IN.</summary>
    public required string CountryCode { get; set; }

    /// <summary>English country name, e.g. India.</summary>
    public required string Country { get; set; }

    public double Latitude { get; set; }

    public double Longitude { get; set; }

    public long Population { get; set; }

    /// <summary>GeoNames feature code, e.g. PPL, PPLA, PPLC.</summary>
    public required string FeatureCode { get; set; }

    public required string TimeZoneId { get; set; }

    /// <summary>
    /// Search order, computed by the database: 0 = Indian capital, seat or city of 100k+; 1 = capital, state or
    /// district seat or city of 100k+ abroad; 2 = any other place.
    /// </summary>
    public byte SearchTier { get; private set; }
}
