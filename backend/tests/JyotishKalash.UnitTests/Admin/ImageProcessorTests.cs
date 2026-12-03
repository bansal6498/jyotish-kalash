using JyotishKalash.Application.Uploads;
using JyotishKalash.Infrastructure.Storage;
using SkiaSharp;

namespace JyotishKalash.UnitTests.Admin;

public sealed class ImageProcessorTests
{
    private readonly SkiaImageProcessor _processor = new();

    [Theory]
    [InlineData(3200, 1600, 1600, 800)]
    [InlineData(1000, 3000, 533, 1600)]
    [InlineData(800, 600, 800, 600)] // never enlarged
    public void Resizes_LongestSideToMax(int width, int height, int expectedWidth, int expectedHeight)
    {
        using var input = new MemoryStream(Encode(width, height, SKEncodedImageFormat.Png));

        var result = _processor.Process(input, 1600);

        Assert.Equal((expectedWidth, expectedHeight), (result.Width, result.Height));
        Assert.Equal("image/jpeg", result.ContentType);
        using var decoded = SKBitmap.Decode(result.Content);
        Assert.Equal((expectedWidth, expectedHeight), (decoded.Width, decoded.Height));
    }

    [Fact]
    public void JpegWithExifRotation_IsTurnedUpright()
    {
        // 200x100: left half red, right half blue, stored with EXIF orientation 6 ("rotate 90° clockwise to view").
        using var bitmap = new SKBitmap(200, 100);
        using (var canvas = new SKCanvas(bitmap))
        {
            canvas.Clear(SKColors.Blue);
            using var red = new SKPaint { Color = SKColors.Red };
            canvas.DrawRect(0, 0, 100, 100, red);
        }

        using var jpeg = bitmap.Encode(SKEncodedImageFormat.Jpeg, 95);
        using var input = new MemoryStream(WithExifOrientation(jpeg.ToArray(), 6));

        var result = _processor.Process(input, 1600);

        // Upright it is 100x200 with red on top (the stored left edge becomes the top edge).
        Assert.Equal((100, 200), (result.Width, result.Height));
        using var decoded = SKBitmap.Decode(result.Content);
        Assert.True(decoded.GetPixel(50, 40).Red > 200, "top should be red");
        Assert.True(decoded.GetPixel(50, 160).Blue > 200, "bottom should be blue");
    }

    [Fact]
    public void TransparentPng_IsFlattenedOntoWhite()
    {
        using var input = new MemoryStream(Encode(10, 10, SKEncodedImageFormat.Png, SKColors.Transparent));

        var result = _processor.Process(input, 1600);

        using var decoded = SKBitmap.Decode(result.Content);
        var pixel = decoded.GetPixel(5, 5);
        Assert.True(pixel.Red > 245 && pixel.Green > 245 && pixel.Blue > 245, pixel.ToString());
    }

    [Fact]
    public void WebP_IsAccepted()
    {
        using var input = new MemoryStream(Encode(50, 40, SKEncodedImageFormat.Webp));

        var result = _processor.Process(input, 1600);

        Assert.Equal((50, 40), (result.Width, result.Height));
    }

    [Fact]
    public void NonImage_IsRejected()
    {
        using var input = new MemoryStream("GIF89a not really"u8.ToArray());

        var error = Assert.Throws<InvalidImageException>(() => _processor.Process(input, 1600));
        Assert.Equal(400, error.StatusCode);
    }

    /// <summary>Inserts a minimal big-endian EXIF APP1 segment with only the Orientation tag after the JPEG SOI marker.</summary>
    private static byte[] WithExifOrientation(byte[] jpeg, ushort orientation)
    {
        byte[] tiff =
        [
            (byte)'M', (byte)'M', 0x00, 0x2A, 0x00, 0x00, 0x00, 0x08, // header, IFD0 at offset 8
            0x00, 0x01, // one entry
            0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, (byte)(orientation >> 8), (byte)orientation, 0x00, 0x00, // Orientation SHORT
            0x00, 0x00, 0x00, 0x00, // no next IFD
        ];
        byte[] exifHeader = [(byte)'E', (byte)'x', (byte)'i', (byte)'f', 0x00, 0x00];
        var length = 2 + exifHeader.Length + tiff.Length;
        byte[] app1 = [0xFF, 0xE1, (byte)(length >> 8), (byte)length, .. exifHeader, .. tiff];
        return [.. jpeg[..2], .. app1, .. jpeg[2..]];
    }

    private static byte[] Encode(int width, int height, SKEncodedImageFormat format, SKColor? color = null)
    {
        using var bitmap = new SKBitmap(width, height, SKColorType.Rgba8888, SKAlphaType.Premul);
        using (var canvas = new SKCanvas(bitmap))
        {
            canvas.Clear(color ?? SKColors.SaddleBrown);
        }

        using var data = bitmap.Encode(format, 90);
        return data.ToArray();
    }
}
