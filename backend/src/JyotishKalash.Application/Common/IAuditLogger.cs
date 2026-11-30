using System.Text.Json;
using JyotishKalash.Domain.Auditing;

namespace JyotishKalash.Application.Common;

public interface IAuditLogger
{
    /// <summary>Adds an audit entry to the current unit of work; it is saved with the caller's SaveChanges.</summary>
    void Record(ActorType actorType, Guid? actorId, string action, string entityType, string? entityId, object? data = null);
}

public sealed class AuditLogger(IAppDbContext db, TimeProvider timeProvider) : IAuditLogger
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public void Record(ActorType actorType, Guid? actorId, string action, string entityType, string? entityId, object? data = null)
    {
        db.AuditLogs.Add(new AuditLog
        {
            ActorType = actorType,
            ActorId = actorId,
            Action = action,
            EntityType = entityType,
            EntityId = entityId,
            DataJson = data is null ? null : JsonSerializer.Serialize(data, JsonOptions),
            CreatedAt = timeProvider.GetUtcNow(),
        });
    }
}
