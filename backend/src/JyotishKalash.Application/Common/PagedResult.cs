namespace JyotishKalash.Application.Common;

/// <summary>One page of results.</summary>
/// <param name="Items">Items on this page.</param>
/// <param name="Page">1-based page number.</param>
/// <param name="PageSize">Requested page size.</param>
/// <param name="TotalCount">Total matching items.</param>
public sealed record PagedResult<T>(IReadOnlyList<T> Items, int Page, int PageSize, int TotalCount);

/// <summary>Paging query (<c>?page=&amp;pageSize=</c>).</summary>
public sealed record PageRequest
{
    public const int MaxPageSize = 100;

    /// <example>1</example>
    public int Page { get; init; } = 1;

    /// <example>20</example>
    public int PageSize { get; init; } = 20;
}
