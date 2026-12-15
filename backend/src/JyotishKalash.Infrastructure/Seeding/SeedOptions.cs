using JyotishKalash.Domain.Admins;

namespace JyotishKalash.Infrastructure.Seeding;

/// <summary>First-run seed data (<c>Seed</c> section). Admin passwords come from user-secrets / Key Vault only.</summary>
public sealed class SeedOptions
{
    public const string SectionName = "Seed";

    public AstrologerSeed Astrologer { get; set; } = new();

    public List<AdminSeed> Admins { get; set; } = [];

    public PlacesSeed Places { get; set; } = new();
}

public sealed class AstrologerSeed
{
    public string DisplayNameEn { get; set; } = "Astrologer";

    public string DisplayNameHi { get; set; } = "ज्योतिषी";

    public List<string> Languages { get; set; } = ["hi", "en"];
}

public sealed class AdminSeed
{
    public string Name { get; set; } = string.Empty;

    public string Email { get; set; } = string.Empty;

    public AdminRole Role { get; set; }

    /// <summary>Initial password. Set via user-secrets / Key Vault; never in appsettings.</summary>
    public string Password { get; set; } = string.Empty;
}

public sealed class PlacesSeed
{
    public bool Enabled { get; set; } = true;

    /// <summary>Gzipped GeoNames TSVs, relative to the app's base directory. Each is loaded once, all or nothing.</summary>
    /// <remarks>Bound from config, which replaces this default list.</remarks>
    public IList<string> Files { get; } = [];
}

/// <summary>Database startup behaviour (<c>Database</c> section).</summary>
public sealed class DatabaseOptions
{
    public const string SectionName = "Database";

    /// <summary>Apply pending EF Core migrations at startup. On in Development; deployments run migrations explicitly.</summary>
    public bool MigrateOnStartup { get; set; }

    /// <summary>Run the seeders at startup (they only insert what is missing).</summary>
    public bool SeedOnStartup { get; set; } = true;
}
