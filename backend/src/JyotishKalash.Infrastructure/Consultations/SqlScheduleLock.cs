using JyotishKalash.Application.Consultations;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Infrastructure.Consultations;

/// <summary>
/// Runs calendar changes for one astrologer one at a time: a transaction plus an exclusive SQL Server application lock
/// (<c>sp_getapplock</c>) named after the astrologer, released when the transaction ends. Works across API instances.
/// Non-relational providers (unit tests) run the action directly.
/// </summary>
public sealed class SqlScheduleLock(AppDbContext db) : IScheduleLock
{
    private const int LockTimeoutMilliseconds = 10_000;

    public async Task<T> RunExclusiveAsync<T>(Guid astrologerId, Func<CancellationToken, Task<T>> action, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(action);

        if (!db.Database.IsRelational())
        {
            return await action(cancellationToken);
        }

        // The retrying execution strategy only allows user transactions inside ExecuteAsync; each attempt starts clean.
        var strategy = db.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async ct =>
        {
            db.ChangeTracker.Clear();
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            var resource = $"consultation-schedule:{astrologerId:N}";
            await db.Database.ExecuteSqlInterpolatedAsync(
                $"""
                DECLARE @result int;
                EXEC @result = sp_getapplock @Resource = {resource}, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = {LockTimeoutMilliseconds};
                IF @result < 0 THROW 51000, 'Could not lock the consultation schedule.', 1;
                """,
                ct);

            var result = await action(ct);
            await transaction.CommitAsync(ct);
            return result;
        }, cancellationToken);
    }
}
