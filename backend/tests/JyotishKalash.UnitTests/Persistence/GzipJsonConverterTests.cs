using System.Text;
using JyotishKalash.Infrastructure.Persistence;

namespace JyotishKalash.UnitTests.Persistence;

public sealed class GzipJsonConverterTests
{
    [Fact]
    public void RoundTrips_HindiAndLargeJson_AndShrinksIt()
    {
        var json = "{\"name\":\"मंगल\",\"items\":[" + string.Join(',', Enumerable.Range(0, 2000).Select(i => $"{{\"n\":{i},\"lord\":\"saturn\"}}")) + "]}";

        var bytes = GzipJsonConverter.Compress(json);

        Assert.Equal(json, GzipJsonConverter.Decompress(bytes));
        Assert.True(bytes.Length * 10 < Encoding.UTF8.GetByteCount(json), $"{bytes.Length} bytes");
    }

    [Fact]
    public void ReadsWhatSqlServerCompressWrites()
    {
        // Output of: SELECT COMPRESS(CONVERT(varchar(max), N'{"planet":"मंगल"}' COLLATE Latin1_General_100_CI_AS_SC_UTF8))
        // — the form the CompressAstrologyJson migration uses for existing rows.
        var fromSql = Convert.FromHexString(
            "1F8B0800000000000400AB562AC849CC4B2D51B2527AB064DD83254D0F964C7FB06493522D008454B7B019000000");

        Assert.Equal("{\"planet\":\"मंगल\"}", GzipJsonConverter.Decompress(fromSql));
    }
}
