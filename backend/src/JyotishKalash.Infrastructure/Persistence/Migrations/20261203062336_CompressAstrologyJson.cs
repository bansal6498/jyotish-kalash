using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace JyotishKalash.Infrastructure.Persistence.Migrations
{
    /// <summary>
    /// Astrology result and raw-provider JSON move from nvarchar(max) to gzip-compressed UTF-8 in varbinary(max)
    /// (see GzipJsonConverter): about 15x smaller. Existing rows are converted in place with COMPRESS(), not lost.
    /// </summary>
    public partial class CompressAstrologyJson : Migration
    {
        private static readonly (string Table, string Column)[] Columns =
        [
            ("Charts", "ResultJson"), ("Charts", "RawJson"),
            ("MatchReports", "ResultJson"), ("MatchReports", "RawJson"),
            ("PanchangCache", "ResultJson"), ("PanchangCache", "RawJson"),
        ];

        // A UTF-8 collation makes varchar(max) hold UTF-8 bytes, which is what the converter reads and writes.
        private const string Utf8 = "Latin1_General_100_CI_AS_SC_UTF8";

        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            foreach (var (table, column) in Columns)
            {
                Swap(migrationBuilder, table, column, "varbinary(max)",
                    $"COMPRESS(CONVERT(varchar(max), [{column}] COLLATE {Utf8}))");
            }
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            foreach (var (table, column) in Columns)
            {
                Swap(migrationBuilder, table, column, "nvarchar(max)",
                    $"CONVERT(nvarchar(max), CONVERT(varchar(max), DECOMPRESS([{column}])) COLLATE {Utf8})");
            }
        }

        /// <summary>Add a column of the new type, fill it from the old one, drop the old one, take its name.</summary>
        private static void Swap(MigrationBuilder mb, string table, string column, string type, string convert)
        {
            var temp = column + "_new";
            mb.Sql($"ALTER TABLE [{table}] ADD [{temp}] {type} NULL;");
            mb.Sql($"UPDATE [{table}] SET [{temp}] = {convert};");
            mb.Sql($"ALTER TABLE [{table}] DROP COLUMN [{column}];");
            mb.Sql($"EXEC sp_rename N'[{table}].[{temp}]', N'{column}', N'COLUMN';");
            mb.Sql($"ALTER TABLE [{table}] ALTER COLUMN [{column}] {type} NOT NULL;");
        }
    }
}
