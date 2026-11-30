using JyotishKalash.Domain.Common;

namespace JyotishKalash.Domain.Astrologers;

/// <summary>An astrologer offering services. Phase 1 has exactly one; everything priced or booked references this id.</summary>
public sealed class Astrologer : Entity
{
    public required string DisplayNameEn { get; set; }

    public required string DisplayNameHi { get; set; }

    public string? BioEn { get; set; }

    public string? BioHi { get; set; }

    public string? PhotoUrl { get; set; }

    /// <summary>Consultation languages as ISO 639-1 codes, e.g. ["hi", "en"].</summary>
    public List<string> Languages { get; set; } = [];

    public bool IsActive { get; set; } = true;
}
