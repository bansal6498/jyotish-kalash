namespace JyotishKalash.Domain.Auditing;

public enum ActorType
{
    User,
    Admin,
    System,
}

/// <summary>Append-only record of admin changes, refunds and other sensitive actions.</summary>
public sealed class AuditLog
{
    public long Id { get; set; }

    public ActorType ActorType { get; set; }

    public Guid? ActorId { get; set; }

    /// <summary>e.g. <c>user.block</c>.</summary>
    public required string Action { get; set; }

    public required string EntityType { get; set; }

    public string? EntityId { get; set; }

    /// <summary>Extra details as JSON. Never personal data such as phone numbers.</summary>
    public string? DataJson { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}
