using JyotishKalash.Domain.Common;

namespace JyotishKalash.Domain.Astrology;

/// <summary>A cached Kundli for a birth profile. Recalculated only when the birth details or the astrology settings change.</summary>
public sealed class Chart : Entity
{
    public Guid BirthProfileId { get; set; }

    /// <summary>Provider that calculated it, e.g. <c>VedAstro</c>.</summary>
    public required string Provider { get; set; }

    /// <summary>SHA-256 of the birth input + settings; a mismatch means the chart is stale.</summary>
    public required string InputHash { get; set; }

    /// <summary>Settings used (ayanamsa, node type, dasa year convention), as JSON.</summary>
    public required string SettingsJson { get; set; }

    /// <summary>Our own <c>ChartResult</c> shape, as JSON.</summary>
    public required string ResultJson { get; set; }

    /// <summary>The provider's raw responses, as JSON, for audit and re-mapping.</summary>
    public required string RawJson { get; set; }
}

/// <summary>A saved Kundli matching (Ashtakoota) report.</summary>
public sealed class MatchReport : Entity
{
    public Guid UserId { get; set; }

    public required string BoyName { get; set; }

    public required string GirlName { get; set; }

    /// <summary>Boy's birth input as JSON.</summary>
    public required string BoyInputJson { get; set; }

    /// <summary>Girl's birth input as JSON.</summary>
    public required string GirlInputJson { get; set; }

    public double TotalPoints { get; set; }

    public required string Provider { get; set; }

    public required string SettingsJson { get; set; }

    public required string ResultJson { get; set; }

    public required string RawJson { get; set; }
}

/// <summary>A planet's sign changes and stations over a long range (<c>TransitTable</c> JSON), one per planet and provider.</summary>
public sealed class TransitTableCache : Entity
{
    public Planet Planet { get; set; }

    public required string Provider { get; set; }

    /// <summary>Ayanamsa used; a different configured one triggers a rebuild.</summary>
    public required string Ayanamsa { get; set; }

    public DateTimeOffset RangeStart { get; set; }

    public DateTimeOffset RangeEnd { get; set; }

    public DateTimeOffset CalculatedAt { get; set; }

    public required string SettingsJson { get; set; }

    public required string ResultJson { get; set; }

    public required string RawJson { get; set; }
}

/// <summary>One Panchang per place per local date.</summary>
public sealed class PanchangCache : Entity
{
    public DateOnly DateLocal { get; set; }

    /// <summary>Rounded latitude/longitude + time zone, e.g. <c>26.47,80.35,Asia/Kolkata</c>.</summary>
    public required string PlaceKey { get; set; }

    public required string Provider { get; set; }

    public required string SettingsJson { get; set; }

    public required string ResultJson { get; set; }

    public required string RawJson { get; set; }
}
