using System.Data;
using JyotishKalash.Application.Horoscopes;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Infrastructure.Horoscopes;

/// <summary>
/// Background job: runs once a day at <c>Horoscopes:DailyRunTime</c> (IST) and writes what the schedule wants — the next
/// <c>DailyDaysAhead</c> days, next month from the 20th, next year from 1 December. Idempotent (existing entries are
/// skipped), so a failed run is finished by the next one; one extra run shortly after start-up fills any gap left
/// while the app was down. One instance at a time (SQL Server app lock). Does
/// nothing until a live text generator is configured.
/// </summary>
public sealed partial class HoroscopeGenerationJob(
    IServiceScopeFactory scopes,
    IOptions<HoroscopeOptions> options,
    TimeProvider timeProvider,
    ILogger<HoroscopeGenerationJob> logger)
    : BackgroundService
{
    private const string LockName = "horoscope-generation";

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!options.Value.AutomationEnabled)
        {
            LogDisabled();
            return;
        }

        try
        {
            // Let startup (migrations, seeding, warm-ups) finish first.
            await Task.Delay(TimeSpan.FromMinutes(1), timeProvider, stoppingToken);
        }
        catch (OperationCanceledException)
        {
            return;
        }

        var warnedNotLive = false;
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var generation = scope.ServiceProvider.GetRequiredService<HoroscopeGenerationService>();
                if (generation.WriterIsLive)
                {
                    await RunOnceAsync(scope.ServiceProvider, generation, stoppingToken);
                }
                else if (!warnedNotLive)
                {
                    LogNotLive();
                    warnedNotLive = true;
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
#pragma warning disable CA1031 // A failed run must not stop the job; the next run finishes the work.
            catch (Exception ex)
#pragma warning restore CA1031
            {
                LogFailed(ex);
            }

            var next = NextRun(timeProvider.GetUtcNow(), options.Value.DailyRunLocalTime, TimeZoneInfo.FindSystemTimeZoneById(options.Value.TimeZoneId));
            LogNextRun(next);
            try
            {
                await Task.Delay(TimeSpan.FromTicks(Math.Max(0, (next - timeProvider.GetUtcNow()).Ticks)), timeProvider, stoppingToken);
            }
            catch (OperationCanceledException)
            {
                return;
            }
        }
    }

    /// <summary>The next time the local clock in <paramref name="zone"/> shows <paramref name="runAt"/>, after <paramref name="now"/>.</summary>
    public static DateTimeOffset NextRun(DateTimeOffset now, TimeOnly runAt, TimeZoneInfo zone)
    {
        ArgumentNullException.ThrowIfNull(zone);
        var local = TimeZoneInfo.ConvertTime(now, zone);
        var date = DateOnly.FromDateTime(local.DateTime);
        if (TimeOnly.FromDateTime(local.DateTime) >= runAt)
        {
            date = date.AddDays(1);
        }

        var wall = date.ToDateTime(runAt);
        return new DateTimeOffset(wall, zone.GetUtcOffset(wall));
    }

    private async Task RunOnceAsync(IServiceProvider services, HoroscopeGenerationService generation, CancellationToken cancellationToken)
    {
        await using var held = await AppLock.TryAcquireAsync(services.GetRequiredService<AppDbContext>(), LockName, cancellationToken);
        if (held is null)
        {
            LogLocked();
            return;
        }

        var today = services.GetRequiredService<SkyDataService>().Today();
        foreach (var (period, start) in generation.Due(today))
        {
            await generation.GenerateAsync(period, start, new GenerationRequest(), cancellationToken);
        }
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Horoscope automation is off (Horoscopes:AutomationEnabled)")]
    private partial void LogDisabled();

    [LoggerMessage(Level = LogLevel.Information, Message = "Horoscope automation is waiting for a text generator (ContentGeneration:Provider)")]
    private partial void LogNotLive();

    [LoggerMessage(Level = LogLevel.Information, Message = "Next horoscope generation run at {NextRun}")]
    private partial void LogNextRun(DateTimeOffset nextRun);

    [LoggerMessage(Level = LogLevel.Information, Message = "Horoscope generation is running on another instance")]
    private partial void LogLocked();

    [LoggerMessage(Level = LogLevel.Error, Message = "Horoscope generation run failed; the next run continues")]
    private partial void LogFailed(Exception exception);
}

/// <summary>
/// A SQL Server application lock held on its own connection for as long as the handle lives (minutes for a run), so it
/// does not keep a transaction open. Databases that are not SQL Server (unit tests) get a lock that always succeeds.
/// </summary>
public sealed class AppLock : IAsyncDisposable
{
    private readonly SqlConnection? _connection;
    private readonly string _resource;

    private AppLock(SqlConnection? connection, string resource)
    {
        _connection = connection;
        _resource = resource;
    }

    /// <returns>The held lock, or null when another session holds it.</returns>
    public static async Task<AppLock?> TryAcquireAsync(AppDbContext db, string resource, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);
        if (!db.Database.IsSqlServer())
        {
            return new AppLock(null, resource);
        }

        var connection = new SqlConnection(db.Database.GetConnectionString());
        try
        {
            await connection.OpenAsync(cancellationToken);
            await using var command = connection.CreateCommand();
            command.CommandText = "sp_getapplock";
            command.CommandType = CommandType.StoredProcedure;
            command.Parameters.AddWithValue("@Resource", resource);
            command.Parameters.AddWithValue("@LockMode", "Exclusive");
            command.Parameters.AddWithValue("@LockOwner", "Session");
            command.Parameters.AddWithValue("@LockTimeout", 0);
            var result = command.Parameters.Add("@Result", SqlDbType.Int);
            result.Direction = ParameterDirection.ReturnValue;
            await command.ExecuteNonQueryAsync(cancellationToken);
            if ((int)result.Value >= 0)
            {
                return new AppLock(connection, resource);
            }
        }
        catch
        {
            await connection.DisposeAsync();
            throw;
        }

        await connection.DisposeAsync();
        return null;
    }

    public async ValueTask DisposeAsync()
    {
        if (_connection is null)
        {
            return;
        }

        try
        {
            await using var command = _connection.CreateCommand();
            command.CommandText = "sp_releaseapplock";
            command.CommandType = CommandType.StoredProcedure;
            command.Parameters.AddWithValue("@Resource", _resource);
            command.Parameters.AddWithValue("@LockOwner", "Session");
            await command.ExecuteNonQueryAsync();
        }
        finally
        {
            // Closing the session releases the lock anyway.
            await _connection.DisposeAsync();
        }
    }
}
