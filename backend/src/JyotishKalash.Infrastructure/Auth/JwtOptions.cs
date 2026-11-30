using System.ComponentModel.DataAnnotations;

namespace JyotishKalash.Infrastructure.Auth;

/// <summary>JWT signing settings (<c>Jwt</c> section). <see cref="SigningKey"/> comes from user-secrets / Key Vault.</summary>
public sealed class JwtOptions
{
    public const string SectionName = "Jwt";

    [Required]
    public string Issuer { get; set; } = "jyotishkalash-api";

    [Required]
    public string Audience { get; set; } = "jyotishkalash";

    /// <summary>HS256 key, at least 32 bytes (e.g. <c>openssl rand -base64 48</c>).</summary>
    [Required]
    [MinLength(32)]
    public string SigningKey { get; set; } = string.Empty;
}
