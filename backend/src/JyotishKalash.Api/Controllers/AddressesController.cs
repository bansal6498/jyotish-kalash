using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Users;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>My delivery addresses; exactly one is the default.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/me/addresses")]
[Authorize(Policy = AuthPolicies.UserOnly)]
[Produces("application/json")]
public sealed class AddressesController(AddressService addresses) : ControllerBase
{
    /// <summary>List my addresses (default first).</summary>
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<AddressDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<AddressDto>>> List(CancellationToken cancellationToken) =>
        Ok(await addresses.ListAsync(User.GetSubjectId(), cancellationToken));

    /// <summary>Get one address.</summary>
    /// <response code="404">Not found (or not mine).</response>
    [HttpGet("{id:guid}")]
    [ProducesResponseType<AddressDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<AddressDto>> Get(Guid id, CancellationToken cancellationToken) =>
        Ok(await addresses.GetAsync(User.GetSubjectId(), id, cancellationToken));

    /// <summary>Add an address. The first one becomes the default automatically.</summary>
    /// <response code="201">Created.</response>
    /// <response code="400">Validation failed.</response>
    /// <response code="409">Address limit reached.</response>
    [HttpPost]
    [ProducesResponseType<AddressDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AddressDto>> Create(AddressRequest request, CancellationToken cancellationToken)
    {
        var created = await addresses.CreateAsync(User.GetSubjectId(), request, cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    /// <summary>Replace an address.</summary>
    /// <response code="400">Validation failed.</response>
    /// <response code="404">Not found (or not mine).</response>
    [HttpPut("{id:guid}")]
    [ProducesResponseType<AddressDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<AddressDto>> Update(Guid id, AddressRequest request, CancellationToken cancellationToken) =>
        Ok(await addresses.UpdateAsync(User.GetSubjectId(), id, request, cancellationToken));

    /// <summary>Delete an address. If it was the default, the oldest remaining one becomes default.</summary>
    /// <response code="204">Deleted.</response>
    /// <response code="404">Not found (or not mine).</response>
    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        await addresses.DeleteAsync(User.GetSubjectId(), id, cancellationToken);
        return NoContent();
    }
}
