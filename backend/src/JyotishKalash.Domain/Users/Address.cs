using JyotishKalash.Domain.Common;

namespace JyotishKalash.Domain.Users;

/// <summary>A delivery address (Indian format).</summary>
public sealed class Address : Entity
{
    public Guid UserId { get; set; }

    public required string Name { get; set; }

    /// <summary>E.164, e.g. +919876543210.</summary>
    public required string Phone { get; set; }

    public required string Line1 { get; set; }

    public string? Line2 { get; set; }

    public required string City { get; set; }

    public required string State { get; set; }

    /// <summary>6-digit Indian PIN code.</summary>
    public required string Pincode { get; set; }

    public string? Landmark { get; set; }

    public bool IsDefault { get; set; }
}
