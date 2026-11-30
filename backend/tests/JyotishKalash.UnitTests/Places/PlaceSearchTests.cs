using FluentValidation.TestHelper;
using JyotishKalash.Application.Places;

namespace JyotishKalash.UnitTests.Places;

public sealed class PlaceSearchTests
{
    [Theory]
    [InlineData("  Kānpur ", "Kanpur")]
    [InlineData("new   delhi", "new delhi")]
    [InlineData("ka%n_pur", "kanpur")]
    [InlineData(null, "")]
    public void Normalise(string? input, string expected) => Assert.Equal(expected, PlaceSearchService.Normalise(input));

    [Theory]
    [InlineData("k")]
    [InlineData(" ")]
    [InlineData(", uttar")]
    public void Query_TooShort_Fails(string q) =>
        new PlaceSearchQueryValidator().TestValidate(new PlaceSearchQuery(q)).ShouldHaveValidationErrorFor(x => x.Q);

    [Fact]
    public void Query_WithArea_Passes() =>
        new PlaceSearchQueryValidator().TestValidate(new PlaceSearchQuery("ka, uttar", 10)).ShouldNotHaveAnyValidationErrors();
}
