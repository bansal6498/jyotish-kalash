using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Users;
using JyotishKalash.Domain.Users;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>My wishlist: poojas, consultation types and shop products saved for later.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/me/wishlist")]
[Authorize(Policy = AuthPolicies.UserOnly)]
[Produces("application/json")]
public sealed class WishlistController(WishlistService wishlist) : ControllerBase
{
    /// <summary>List my saved items, newest first. Items no longer on sale are left out.</summary>
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<WishlistItemDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<WishlistItemDto>>> List(CancellationToken cancellationToken) =>
        Ok(await wishlist.ListAsync(User.GetSubjectId(), cancellationToken));

    /// <summary>Save an item. Saving one that is already saved does nothing.</summary>
    /// <remarks><c>kind</c> is <c>pooja</c>, <c>consultation</c> or <c>product</c>; <c>itemId</c> is that item's id.</remarks>
    /// <response code="204">Saved.</response>
    /// <response code="404">No such item on sale.</response>
    /// <response code="409">Wishlist is full.</response>
    [HttpPut("{kind}/{itemId:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<IActionResult> Add(WishlistKind kind, Guid itemId, CancellationToken cancellationToken)
    {
        await wishlist.AddAsync(User.GetSubjectId(), kind, itemId, cancellationToken);
        return NoContent();
    }

    /// <summary>Remove an item. Removing one that is not saved does nothing.</summary>
    /// <remarks><c>kind</c> is <c>pooja</c>, <c>consultation</c> or <c>product</c>; <c>itemId</c> is that item's id.</remarks>
    /// <response code="204">Removed.</response>
    [HttpDelete("{kind}/{itemId:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Remove(WishlistKind kind, Guid itemId, CancellationToken cancellationToken)
    {
        await wishlist.RemoveAsync(User.GetSubjectId(), kind, itemId, cancellationToken);
        return NoContent();
    }
}
