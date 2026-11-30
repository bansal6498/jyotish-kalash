using JyotishKalash.Domain.Users;

namespace JyotishKalash.UnitTests.Users;

public sealed class SingleFlagRuleTests
{
    private sealed class Item(string name, bool flagged = false)
    {
        public string Name { get; } = name;

        public bool Flagged { get; set; } = flagged;
    }

    private static void Choose(List<Item> items, Item chosen) => SingleFlagRule.Choose(items, chosen, i => i.Flagged, (i, v) => i.Flagged = v);

    private static void EnsureOne(List<Item> items) => SingleFlagRule.EnsureOne(items, i => i.Flagged, (i, v) => i.Flagged = v);

    [Fact]
    public void Choose_FlagsChosen_AndClearsOthers()
    {
        var a = new Item("a", flagged: true);
        var b = new Item("b");
        var c = new Item("c");
        List<Item> items = [a, b, c];

        Choose(items, c);

        Assert.Equal(["c"], items.Where(i => i.Flagged).Select(i => i.Name));
    }

    [Fact]
    public void EnsureOne_NoneFlagged_FlagsFirst()
    {
        List<Item> items = [new("a"), new("b")];

        EnsureOne(items);

        Assert.Equal(["a"], items.Where(i => i.Flagged).Select(i => i.Name));
    }

    [Fact]
    public void EnsureOne_SeveralFlagged_KeepsFirstFlagged()
    {
        List<Item> items = [new("a"), new("b", flagged: true), new("c", flagged: true)];

        EnsureOne(items);

        Assert.Equal(["b"], items.Where(i => i.Flagged).Select(i => i.Name));
    }

    [Fact]
    public void EnsureOne_ExactlyOneFlagged_LeavesAlone()
    {
        List<Item> items = [new("a"), new("b", flagged: true)];

        EnsureOne(items);

        Assert.Equal(["b"], items.Where(i => i.Flagged).Select(i => i.Name));
    }

    [Fact]
    public void EnsureOne_Empty_DoesNothing()
    {
        List<Item> items = [];

        EnsureOne(items);

        Assert.Empty(items);
    }
}
