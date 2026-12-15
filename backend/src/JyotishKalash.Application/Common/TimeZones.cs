namespace JyotishKalash.Application.Common;

public static class TimeZones
{
    /// <summary>
    /// True for IANA ids known to the runtime (e.g. Asia/Kolkata, Europe/Kyiv); false for Windows ids or unknown zones.
    /// Checks the zone itself rather than an IANA→Windows mapping, so newer IANA zones without a Windows twin pass.
    /// </summary>
    public static bool IsIanaId(string? id) =>
        !string.IsNullOrWhiteSpace(id)
        && TimeZoneInfo.TryFindSystemTimeZoneById(id, out var zone)
        && zone.HasIanaId;
}
