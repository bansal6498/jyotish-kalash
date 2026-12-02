using JyotishKalash.Application.Uploads;
using SkiaSharp;

namespace JyotishKalash.Infrastructure.Storage;

/// <summary>
/// Image processing with SkiaSharp (MIT): decodes JPEG/PNG/WebP, applies the EXIF orientation, shrinks so the longest
/// side is at most <c>maxDimension</c>, flattens transparency onto white and re-encodes as JPEG. Re-encoding also drops
/// EXIF metadata (GPS location etc.) from phone photos.
/// </summary>
public sealed class SkiaImageProcessor : IImageProcessor
{
    /// <summary>Refuse images that would need more memory than this to decode (decompression bombs).</summary>
    private const long MaxPixels = 40_000_000;

    private const int JpegQuality = 85;

    private static readonly HashSet<SKEncodedImageFormat> AllowedFormats =
        [SKEncodedImageFormat.Jpeg, SKEncodedImageFormat.Png, SKEncodedImageFormat.Webp];

    public ProcessedImage Process(Stream input, int maxDimension)
    {
        ArgumentNullException.ThrowIfNull(input);
        ArgumentOutOfRangeException.ThrowIfLessThan(maxDimension, 1);

        // SKCodec needs a seekable stream.
        using var buffer = new MemoryStream();
        input.CopyTo(buffer);
        buffer.Position = 0;

        using var codec = SKCodec.Create(buffer) ?? throw new InvalidImageException("The file is not a valid image.");
        if (!AllowedFormats.Contains(codec.EncodedFormat))
        {
            throw new InvalidImageException("Only JPEG, PNG and WebP images are allowed.");
        }

        var info = codec.Info;
        if (info.Width <= 0 || info.Height <= 0 || (long)info.Width * info.Height > MaxPixels)
        {
            throw new InvalidImageException("The image is too large to process.");
        }

        using var decoded = SKBitmap.Decode(codec, info.WithColorType(SKColorType.Rgba8888).WithAlphaType(SKAlphaType.Premul))
            ?? throw new InvalidImageException("The file is not a valid image.");

        var origin = codec.EncodedOrigin;
        var swap = origin is SKEncodedOrigin.LeftTop or SKEncodedOrigin.RightTop or SKEncodedOrigin.RightBottom or SKEncodedOrigin.LeftBottom;
        var (srcW, srcH) = swap ? (decoded.Height, decoded.Width) : (decoded.Width, decoded.Height);

        var scale = Math.Min(1.0, (double)maxDimension / Math.Max(srcW, srcH));
        var width = Math.Max(1, (int)Math.Round(srcW * scale));
        var height = Math.Max(1, (int)Math.Round(srcH * scale));

        using var surface = SKSurface.Create(new SKImageInfo(width, height, SKColorType.Rgba8888, SKAlphaType.Premul))
            ?? throw new InvalidOperationException("Could not allocate an image surface.");
        var canvas = surface.Canvas;
        canvas.Clear(SKColors.White);
        canvas.SetMatrix(OrientationMatrix(origin, width, height));

        // Draw the decoded bitmap into the (possibly rotated) destination box.
        var dest = swap ? new SKRect(0, 0, height, width) : new SKRect(0, 0, width, height);
        using var image = SKImage.FromBitmap(decoded);
        using var paint = new SKPaint { IsAntialias = true };
        canvas.DrawImage(image, dest, new SKSamplingOptions(SKCubicResampler.Mitchell), paint);
        canvas.Flush();

        using var output = surface.Snapshot();
        using var data = output.Encode(SKEncodedImageFormat.Jpeg, JpegQuality)
            ?? throw new InvalidOperationException("Could not encode the image.");

        return new ProcessedImage(data.ToArray(), "image/jpeg", ".jpg", width, height);
    }

    /// <summary>Maps the stored pixel grid onto an upright <paramref name="width"/> × <paramref name="height"/> canvas.</summary>
    private static SKMatrix OrientationMatrix(SKEncodedOrigin origin, int width, int height) => origin switch
    {
        SKEncodedOrigin.TopRight => new SKMatrix(-1, 0, width, 0, 1, 0, 0, 0, 1),
        SKEncodedOrigin.BottomRight => new SKMatrix(-1, 0, width, 0, -1, height, 0, 0, 1),
        SKEncodedOrigin.BottomLeft => new SKMatrix(1, 0, 0, 0, -1, height, 0, 0, 1),
        SKEncodedOrigin.LeftTop => new SKMatrix(0, 1, 0, 1, 0, 0, 0, 0, 1),
        SKEncodedOrigin.RightTop => new SKMatrix(0, -1, width, 1, 0, 0, 0, 0, 1),
        SKEncodedOrigin.RightBottom => new SKMatrix(0, -1, width, -1, 0, height, 0, 0, 1),
        SKEncodedOrigin.LeftBottom => new SKMatrix(0, 1, 0, -1, 0, height, 0, 0, 1),
        _ => SKMatrix.Identity,
    };
}
