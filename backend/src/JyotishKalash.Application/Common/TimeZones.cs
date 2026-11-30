namespace JyotishKalash.Application.Common;

public static class TimeZones
{
    /// <summary>True for IANA ids known to the runtime (e.g. Asia/Kolkata); false for Windows ids or unknown zones.</summary>
    public static bool IsIanaId(string? id) =>
        !string.IsNullOrWhiteSpace(id)
        && (id == "UTC" || TimeZoneInfo.TryConvertIanaIdToWindowsId(id, out _))
        && TimeZoneInfo.TryFindSystemTimeZoneById(id, out _);
}
