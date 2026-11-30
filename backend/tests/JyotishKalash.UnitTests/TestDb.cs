using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;

namespace JyotishKalash.UnitTests;

/// <summary>EF Core in-memory database with the real timestamp interceptor, for service-level unit tests.</summary>
internal static class TestDb
{
    public static AppDbContext Create(FakeTimeProvider time) =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .AddInterceptors(new AuditableInterceptor(time))
            .Options);

    public static FakeTimeProvider Clock() => new(new DateTimeOffset(2026, 11, 30, 10, 0, 0, TimeSpan.Zero));
}
