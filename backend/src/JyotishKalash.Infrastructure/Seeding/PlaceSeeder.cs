using System.Data;
using System.Globalization;
using System.Runtime.CompilerServices;
using System.IO.Compression;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Infrastructure.Seeding;

/// <summary>
/// Bulk-loads each GeoNames places file into the Places table, once. A file counts as loaded when its first place
/// is in the table. Each file loads all or nothing: an interrupted load (e.g. a host that kills a slow startup)
/// rolls back, so the next start loads the whole file again instead of skipping a half-filled one. This lets a
/// new file (e.g. world places) be added to a database that already holds the earlier ones.
/// </summary>
public sealed partial class PlaceSeeder(AppDbContext db, IOptions<SeedOptions> options, ILogger<PlaceSeeder> logger)
{
    private const int BatchSize = 20_000;

    public async Task SeedAsync(CancellationToken cancellationToken)
    {
        var settings = options.Value.Places;
        if (!settings.Enabled)
        {
            return;
        }

        foreach (var file in settings.Files)
        {
            await SeedFileAsync(Path.IsPathRooted(file) ? file : Path.Combine(AppContext.BaseDirectory, file), cancellationToken);
        }
    }

    private async Task SeedFileAsync(string path, CancellationToken cancellationToken)
    {
        if (!File.Exists(path))
        {
            LogFileMissing(path);
            return;
        }

        var firstId = await FirstIdAsync(path, cancellationToken);
        if (firstId is null || await db.Places.AnyAsync(p => p.Id == firstId, cancellationToken))
        {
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
            var name = Path.GetFileName(path);
            LogSeeded(count, name);
        }
        finally
        {
            if (openedHere)
            {
                await connection.CloseAsync();
            }
        }
    }

    private static async Task<int?> FirstIdAsync(string path, CancellationToken cancellationToken)
    {
        await foreach (var row in ReadRowsAsync(path, cancellationToken))
        {
            return row.Id;
        }

        return null;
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

        var total = 0;
        await foreach (var r in ReadRowsAsync(path, cancellationToken))
        {
            table.Rows.Add(r.Id, r.Name, r.AsciiName, NullIfEmpty(r.District), NullIfEmpty(r.State), r.CountryCode, r.Country,
                r.Latitude, r.Longitude, r.Population, r.FeatureCode, r.TimeZoneId);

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

    /// <summary>
    /// Reads a gzipped TSV: '#' comment lines, then a header naming the columns. The India file has no country
    /// columns; its rows are India.
    /// </summary>
    public static async IAsyncEnumerable<PlaceRow> ReadRowsAsync(string path, [EnumeratorCancellation] CancellationToken cancellationToken)
    {
        await using var file = File.OpenRead(path);
        await using var gzip = new GZipStream(file, CompressionMode.Decompress);
        using var reader = new StreamReader(gzip);

        Dictionary<string, int>? columns = null;
        string? line;
        while ((line = await reader.ReadLineAsync(cancellationToken)) is not null)
        {
            if (line.Length == 0 || line[0] == '#')
            {
                continue;
            }

            var f = line.Split('\t');
            if (columns is null)
            {
                columns = f.Select((name, i) => (name, i)).ToDictionary(x => x.name, x => x.i, StringComparer.Ordinal);
                continue;
            }

            string Get(string name) => f[columns[name]];
            string Optional(string name, string fallback) => columns.TryGetValue(name, out var i) ? f[i] : fallback;

            yield return new PlaceRow(
                int.Parse(Get("geonameId"), CultureInfo.InvariantCulture),
                Get("name"),
                Get("asciiName"),
                Get("district"),
                Get("state"),
                Optional("countryCode", "IN"),
                Optional("country", "India"),
                double.Parse(Get("latitude"), CultureInfo.InvariantCulture),
                double.Parse(Get("longitude"), CultureInfo.InvariantCulture),
                long.Parse(Get("population"), CultureInfo.InvariantCulture),
                Get("featureCode"),
                Get("timeZone"));
        }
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
        table.Columns.Add("Country", typeof(string));
        table.Columns.Add("Latitude", typeof(double));
        table.Columns.Add("Longitude", typeof(double));
        table.Columns.Add("Population", typeof(long));
        table.Columns.Add("FeatureCode", typeof(string));
        table.Columns.Add("TimeZoneId", typeof(string));
        return table;
    }

    private static object NullIfEmpty(string value) => value.Length == 0 ? DBNull.Value : value;

    [LoggerMessage(Level = LogLevel.Information, Message = "Seeded {Count} places from {File}")]
    private partial void LogSeeded(int count, string file);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Places seed file not found at {Path}; its places will be missing from search")]
    private partial void LogFileMissing(string path);
}

/// <summary>One row of a places seed file.</summary>
public sealed record PlaceRow(
    int Id,
    string Name,
    string AsciiName,
    string District,
    string State,
    string CountryCode,
    string Country,
    double Latitude,
    double Longitude,
    long Population,
    string FeatureCode,
    string TimeZoneId);
