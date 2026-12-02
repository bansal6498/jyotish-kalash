using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Uploads;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Infrastructure.Storage;

/// <summary>Blob Storage settings (<c>Storage</c> section).</summary>
public sealed class StorageOptions
{
    public const string SectionName = "Storage";

    /// <summary>Storage connection string. Locally <c>UseDevelopmentStorage=true</c> (Azurite).</summary>
    public string ConnectionString { get; set; } = string.Empty;

    /// <summary>Container for public media (astrologer photo, product and pooja images).</summary>
    public string Container { get; set; } = "media";

    /// <summary>
    /// Public base URL for files, e.g. a CDN endpoint (<c>https://cdn.example.com/media</c>). Empty = the container URL.
    /// </summary>
    public string PublicBaseUrl { get; set; } = string.Empty;

    /// <summary>
    /// Create the container with anonymous blob read access on first use. On for local development (Azurite);
    /// in Azure the container is created by infrastructure (1.12).
    /// </summary>
    public bool CreateContainer { get; set; }
}

/// <summary>Stores files in one Blob Storage container. Files are immutable (unique names), so they are cached for a year.</summary>
public sealed class BlobFileStorage : IFileStorage, IDisposable
{
    private const string CacheControl = "public, max-age=31536000, immutable";

    private readonly StorageOptions _options;
    private readonly Lazy<BlobContainerClient> _container;
    private readonly SemaphoreSlim _createLock = new(1, 1);
    private bool _containerReady;

    public BlobFileStorage(IOptions<StorageOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _options = options.Value;
        _container = new Lazy<BlobContainerClient>(() =>
            new BlobServiceClient(_options.ConnectionString).GetBlobContainerClient(_options.Container));
    }

    private bool Configured => !string.IsNullOrWhiteSpace(_options.ConnectionString);

    public async Task<string> UploadAsync(string path, Stream content, string contentType, CancellationToken cancellationToken)
    {
        if (!Configured)
        {
            throw new AppException(503, "storage.not_configured", "File storage is not configured.");
        }

        await EnsureContainerAsync(cancellationToken);
        var blob = _container.Value.GetBlobClient(path);
        await blob.UploadAsync(content, new BlobUploadOptions
        {
            HttpHeaders = new BlobHttpHeaders { ContentType = contentType, CacheControl = CacheControl },
        }, cancellationToken);

        return PublicBase() + "/" + path;
    }

    public bool IsOwnUrl(string url)
    {
        if (!Configured || string.IsNullOrWhiteSpace(url))
        {
            return false;
        }

        var prefix = PublicBase() + "/";
        return url.StartsWith(prefix, StringComparison.Ordinal)
            && url.Length > prefix.Length
            && Uri.TryCreate(url, UriKind.Absolute, out _)
            && !url.Contains("..", StringComparison.Ordinal);
    }

    public void Dispose() => _createLock.Dispose();

    private string PublicBase() =>
        (string.IsNullOrWhiteSpace(_options.PublicBaseUrl) ? _container.Value.Uri.ToString() : _options.PublicBaseUrl).TrimEnd('/');

    private async Task EnsureContainerAsync(CancellationToken cancellationToken)
    {
        if (!_options.CreateContainer || _containerReady)
        {
            return;
        }

        await _createLock.WaitAsync(cancellationToken);
        try
        {
            if (!_containerReady)
            {
                await _container.Value.CreateIfNotExistsAsync(PublicAccessType.Blob, cancellationToken: cancellationToken);
                _containerReady = true;
            }
        }
        finally
        {
            _createLock.Release();
        }
    }
}
