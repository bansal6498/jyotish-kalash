using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace JyotishKalash.Infrastructure.Persistence;

/// <summary>Used only by <c>dotnet ef</c> to build the model for migrations; never connects.</summary>
public sealed class DesignTimeDbContextFactory : IDesignTimeDbContextFactory<AppDbContext>
{
    public AppDbContext CreateDbContext(string[] args) =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlServer("Server=localhost;Database=JyotishKalash_Design;Trusted_Connection=False;TrustServerCertificate=True")
            .Options);
}
