namespace JyotishKalash.Domain.Users;

/// <summary>
/// Keeps exactly one item flagged in a user's collection (primary birth profile, default address).
/// Callers pass the user's current items, including the one being added or changed.
/// </summary>
public static class SingleFlagRule
{
    /// <summary>Flags <paramref name="chosen"/> and clears the flag on every other item.</summary>
    public static void Choose<T>(IEnumerable<T> items, T chosen, Func<T, bool> get, Action<T, bool> set)
        where T : class
    {
        ArgumentNullException.ThrowIfNull(items);
        ArgumentNullException.ThrowIfNull(get);
        ArgumentNullException.ThrowIfNull(set);

        foreach (var item in items)
        {
            set(item, ReferenceEquals(item, chosen));
        }
    }

    /// <summary>
    /// Ensures one item is flagged: if none is (e.g. the flagged one was deleted or the list is new),
    /// flags the first item in <paramref name="items"/> order. Does nothing for an empty list.
    /// </summary>
    public static void EnsureOne<T>(IReadOnlyList<T> items, Func<T, bool> get, Action<T, bool> set)
        where T : class
    {
        ArgumentNullException.ThrowIfNull(items);
        ArgumentNullException.ThrowIfNull(get);
        ArgumentNullException.ThrowIfNull(set);

        if (items.Count == 0)
        {
            return;
        }

        var flagged = items.Where(get).ToList();
        if (flagged.Count == 1)
        {
            return;
        }

        Choose(items, flagged.Count > 1 ? flagged[0] : items[0], get, set);
    }
}
