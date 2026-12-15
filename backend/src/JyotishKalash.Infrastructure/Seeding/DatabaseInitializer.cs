using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Infrastructure.Seeding;

public static class DatabaseInitializer
{
    /// <summary>Applies migrations (if enabled) and runs the seeders (if enabled).</summary>
    public static async Task InitializeDatabaseAsync(this IServiceProvider services, CancellationToken cancellationToken = default)
    {
        await using var scope = services.CreateAsyncScope();
        var options = scope.ServiceProvider.GetRequiredService<IOptions<DatabaseOptions>>().Value;

        if (options.MigrateOnStartup)
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>().Database;
            // Some migrations rebuild indexes on big tables (e.g. Places, 700k rows): give them more than the 30 s default.
            db.SetCommandTimeout(TimeSpan.FromMinutes(10));
            await db.MigrateAsync(cancellationToken);
        }

        if (options.SeedOnStartup)
        {
            await scope.ServiceProvider.GetRequiredService<DatabaseSeeder>().SeedAsync(cancellationToken);
            await scope.ServiceProvider.GetRequiredService<PlaceSeeder>().SeedAsync(cancellationToken);
        }
    }
}
