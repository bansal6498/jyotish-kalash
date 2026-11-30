namespace JyotishKalash.Domain.Common;

/// <summary>Entities that are hidden instead of removed. A global query filter excludes deleted rows.</summary>
public interface ISoftDeletable
{
    bool IsDeleted { get; set; }

    DateTimeOffset? DeletedAt { get; set; }
}
