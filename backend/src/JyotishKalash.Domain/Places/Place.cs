namespace JyotishKalash.Domain.Places;

/// <summary>A populated place in India, seeded from GeoNames (CC BY 4.0).</summary>
public sealed class Place
{
    /// <summary>GeoNames id.</summary>
    public int Id { get; set; }

    public required string Name { get; set; }

    /// <summary>Name without diacritics; used for search and display.</summary>
    public required string AsciiName { get; set; }

    public string? District { get; set; }

    public string? State { get; set; }

    public required string CountryCode { get; set; }

    public double Latitude { get; set; }

    public double Longitude { get; set; }

    public long Population { get; set; }

    /// <summary>GeoNames feature code, e.g. PPL, PPLA, PPLC.</summary>
    public required string FeatureCode { get; set; }

    public required string TimeZoneId { get; set; }
}
