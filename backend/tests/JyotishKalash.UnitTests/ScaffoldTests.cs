namespace JyotishKalash.UnitTests;

// Placeholder so the test project runs in CI until real business-rule tests arrive (1.2+).
public sealed class ScaffoldTests
{
    [Fact]
    public void SolutionReferencesResolve()
    {
        Assert.Equal("JyotishKalash.Application", typeof(Application.ApplicationAssemblyMarker).Assembly.GetName().Name);
        Assert.Equal("JyotishKalash.Domain", typeof(Domain.DomainAssemblyMarker).Assembly.GetName().Name);
    }
}
