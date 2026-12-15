using System.IO.Compression;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace JyotishKalash.Infrastructure.Persistence;

/// <summary>
/// Stores a large JSON string as gzip-compressed UTF-8 in a <c>varbinary(max)</c> column. A Kundli's JSON
/// (our result + VedAstro's raw reply) is ~750 KB as nvarchar and ~50 KB like this. The bytes are what
/// SQL Server's <c>COMPRESS()</c> writes, so <c>CAST(DECOMPRESS(col) AS varchar(max))</c> under a UTF-8
/// collation reads it in SQL.
/// </summary>
public sealed class GzipJsonConverter() : ValueConverter<string, byte[]>(json => Compress(json), bytes => Decompress(bytes))
{
    public static byte[] Compress(string json)
    {
        using var output = new MemoryStream();
        using (var gzip = new GZipStream(output, CompressionLevel.Optimal, leaveOpen: true))
        {
            gzip.Write(Encoding.UTF8.GetBytes(json));
        }

        return output.ToArray();
    }

    public static string Decompress(byte[] bytes)
    {
        using var input = new MemoryStream(bytes);
        using var gzip = new GZipStream(input, CompressionMode.Decompress);
        using var reader = new StreamReader(gzip, Encoding.UTF8);
        return reader.ReadToEnd();
    }
}

internal static class GzipJsonPropertyExtensions
{
    /// <summary>Keep this JSON property gzip-compressed in the database (see <see cref="GzipJsonConverter"/>).</summary>
    public static PropertyBuilder<string> IsGzipJson(this PropertyBuilder<string> property) =>
        property.HasConversion(new GzipJsonConverter()).HasColumnType("varbinary(max)");

    /// <summary>Same for an optional JSON property (EF Core never passes null to the converter).</summary>
    public static PropertyBuilder<string?> IsOptionalGzipJson(this PropertyBuilder<string?> property) =>
        property.HasConversion((ValueConverter)new GzipJsonConverter()).HasColumnType("varbinary(max)");
}
