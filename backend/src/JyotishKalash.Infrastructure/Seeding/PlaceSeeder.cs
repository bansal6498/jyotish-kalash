using System.Data;
using System.Globalization;
using System.IO.Compression;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Infrastructure.Seeding;

/// <summary>
/// Bulk-loads the GeoNames India places file into an empty Places table, all or nothing: an interrupted load
/// (e.g. a host that kills a slow startup) rolls back, so the next start loads the whole file again instead of
/// skipping a half-filled table.
/// </summary>
public sealed partial class PlaceSeeder(AppDbContext db, IOptions<SeedOptions> options, ILogger<PlaceSeeder> logger)
{
    private const int BatchSize = 20_000;

    public async Task SeedAsync(CancellationToken cancellationToken)
    {
        var settings = options.Value.Places;
        if (!settings.Enabled || await db.Places.AnyAsync(cancellationToken))
        {
            return;
        }

        var path = Path.IsPathRooted(settings.File) ? settings.File : Path.Combine(AppContext.BaseDirectory, settings.File);
        if (!File.Exists(path))
        {
            LogFileMissing(path);
            return;
        }

        var connection = (SqlConnection)db.Database.GetDbConnection();
        var openedHere = connection.State != ConnectionState.Open;
        if (openedHere)
        {
            await connection.OpenAsync(cancellationToken);
        }

        try
        {
            await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(cancellationToken);
            var count = await LoadAsync(path, connection, transaction, cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            LogSeeded(count);
        }
        finally
        {
            if (openedHere)
            {
                await connection.CloseAsync();
            }
        }
    }

    private static async Task<int> LoadAsync(string path, SqlConnection connection, SqlTransaction transaction, CancellationToken cancellationToken)
    {
        using var table = CreateTable();
        using var bulk = new SqlBulkCopy(connection, SqlBulkCopyOptions.Default, transaction)
        {
            DestinationTableName = "Places",
            BatchSize = BatchSize,
            BulkCopyTimeout = 600,
        };
        foreach (DataColumn column in table.Columns)
        {
            bulk.ColumnMappings.Add(column.ColumnName, column.ColumnName);
        }

        await using var file = File.OpenRead(path);
        await using var gzip = new GZipStream(file, CompressionMode.Decompress);
        using var reader = new StreamReader(gzip);

        var total = 0;
        string? line;
        var headerSeen = false;
        while ((line = await reader.ReadLineAsync(cancellationToken)) is not null)
        {
            if (line.Length == 0 || line[0] == '#')
            {
                continue;
            }

            if (!headerSeen)
            {
                headerSeen = true; // column header row
                continue;
            }

            var f = line.Split('\t');
            table.Rows.Add(
                int.Parse(f[0], CultureInfo.InvariantCulture),
                f[1],
                f[2],
                NullIfEmpty(f[3]),
                NullIfEmpty(f[4]),
                "IN",
                double.Parse(f[5], CultureInfo.InvariantCulture),
                double.Parse(f[6], CultureInfo.InvariantCulture),
                long.Parse(f[7], CultureInfo.InvariantCulture),
                f[8],
                f[9]);

            if (table.Rows.Count == BatchSize)
            {
                await bulk.WriteToServerAsync(table, cancellationToken);
                total += table.Rows.Count;
                table.Clear();
            }
        }

        if (table.Rows.Count > 0)
        {
            await bulk.WriteToServerAsync(table, cancellationToken);
            total += table.Rows.Count;
        }

        return total;
    }

    private static DataTable CreateTable()
    {
        var table = new DataTable { Locale = CultureInfo.InvariantCulture };
        table.Columns.Add("Id", typeof(int));
        table.Columns.Add("Name", typeof(string));
        table.Columns.Add("AsciiName", typeof(string));
        table.Columns.Add("District", typeof(string));
        table.Columns.Add("State", typeof(string));
        table.Columns.Add("CountryCode", typeof(string));
        table.Columns.Add("Latitude", typeof(double));
        table.Columns.Add("Longitude", typeof(double));
        table.Columns.Add("Population", typeof(long));
        table.Columns.Add("FeatureCode", typeof(string));
        table.Columns.Add("TimeZoneId", typeof(string));
        return table;
    }

    private static object NullIfEmpty(string value) => value.Length == 0 ? DBNull.Value : value;

    [LoggerMessage(Level = LogLevel.Information, Message = "Seeded {Count} places")]
    private partial void LogSeeded(int count);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Places seed file not found at {Path}; place search will return no results")]
    private partial void LogFileMissing(string path);
}
