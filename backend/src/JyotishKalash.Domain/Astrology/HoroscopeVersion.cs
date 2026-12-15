using JyotishKalash.Domain.Common;

namespace JyotishKalash.Domain.Astrology;

/// <summary>What happened to a horoscope when a <see cref="HoroscopeVersion"/> was recorded.</summary>
public enum HoroscopeVersionAction
{
    /// <summary>Written by the automatic pipeline (scheduled job or CLI).</summary>
    Generated,

    /// <summary>Written again by the pipeline: the admin "regenerate" action or a forced CLI rewrite.</summary>
    Regenerated,

    /// <summary>Text or sections saved in the admin panel.</summary>
    Edited,

    /// <summary>Filled from the previous period in the admin panel.</summary>
    Copied,

    /// <summary>Published, or scheduled to publish.</summary>
    Published,

    /// <summary>Taken off the app.</summary>
    Unpublished,
}

/// <summary>
/// Append-only snapshot of a <see cref="Horoscope"/> after each change, so the original generated text, every edit,
/// every regeneration and every published text can be read back. Never updated or deleted.
/// </summary>
public sealed class HoroscopeVersion : Entity
{
    public Guid HoroscopeId { get; set; }

    /// <summary>1, 2, 3 … per horoscope, in the order the changes were saved.</summary>
    public int Number { get; set; }

    public HoroscopeVersionAction Action { get; set; }

    /// <summary>The admin who made the change; null for the automatic pipeline.</summary>
    public Guid? ActorId { get; set; }

    public HoroscopeSource Source { get; set; }

    public HoroscopeStatus Status { get; set; }

    public DateTimeOffset? PublishedAt { get; set; }

    public string TextEn { get; set; } = string.Empty;

    public string TextHi { get; set; } = string.Empty;

    public string? ContentEnJson { get; set; }

    public string? ContentHiJson { get; set; }

    /// <summary>Generator, versions, attempts, issues and token usage at the time (generated entries only).</summary>
    public string? GenerationJson { get; set; }

    /// <summary>Snapshot of <paramref name="horoscope"/> as it is now; counts up <see cref="Horoscope.VersionNumber"/>.</summary>
    public static HoroscopeVersion Of(Horoscope horoscope, HoroscopeVersionAction action, Guid? actorId)
    {
        ArgumentNullException.ThrowIfNull(horoscope);
        horoscope.VersionNumber++;
        return new HoroscopeVersion
        {
            HoroscopeId = horoscope.Id,
            Number = horoscope.VersionNumber,
            Action = action,
            ActorId = actorId,
            Source = horoscope.Source,
            Status = horoscope.Status,
            PublishedAt = horoscope.PublishedAt,
            TextEn = horoscope.TextEn,
            TextHi = horoscope.TextHi,
            ContentEnJson = horoscope.ContentEnJson,
            ContentHiJson = horoscope.ContentHiJson,
            GenerationJson = horoscope.GenerationJson,
        };
    }
}
