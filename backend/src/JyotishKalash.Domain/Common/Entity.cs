namespace JyotishKalash.Domain.Common;

/// <summary>Base type for persisted entities. <see cref="CreatedAt"/>/<see cref="UpdatedAt"/> are set by the DbContext.</summary>
public abstract class Entity
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }
}
