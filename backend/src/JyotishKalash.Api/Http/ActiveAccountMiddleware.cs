using System.Security.Claims;
using JyotishKalash.Application.Auth;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Users;
using JyotishKalash.Infrastructure.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Api.Http;

/// <summary>
/// Access tokens live for 15 minutes and cannot be recalled, so every request that needs a token also checks the account
/// behind it: a user must still exist (not deleted) and not be blocked; an admin must still be active. Runs after
/// authorization, so only for requests that passed it; endpoints marked <c>[AllowAnonymous]</c> are skipped.
/// </summary>
public sealed class ActiveAccountMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context, IAppDbContext db)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(db);

        var endpoint = context.GetEndpoint();
        if (endpoint is not null
            && endpoint.Metadata.GetMetadata<IAllowAnonymous>() is null
            && context.User.Identity?.IsAuthenticated == true
            && Guid.TryParse(context.User.FindFirstValue(AuthClaims.Subject), out var subjectId))
        {
            var cancellationToken = context.RequestAborted;
            switch (context.User.FindFirstValue(AuthClaims.TokenUse))
            {
                case AuthClaims.UserToken:
                    // Deleted users are hidden by the query filter, so they read as "not found".
                    var status = await db.Users.AsNoTracking()
                        .Where(u => u.Id == subjectId)
                        .Select(u => (UserStatus?)u.Status)
                        .FirstOrDefaultAsync(cancellationToken);
                    if (status is null)
                    {
                        throw new UnauthorizedException("auth.user_not_found", "User no longer exists.");
                    }

                    if (status == UserStatus.Blocked)
                    {
                        throw UserAuthService.UserBlocked();
                    }

                    break;

                case AuthClaims.AdminToken:
                    if (!await db.AdminUsers.AsNoTracking().AnyAsync(a => a.Id == subjectId && a.IsActive, cancellationToken))
                    {
                        throw new UnauthorizedException("auth.admin_inactive", "This admin account is no longer active.");
                    }

                    break;
            }
        }

        await next(context);
    }
}
