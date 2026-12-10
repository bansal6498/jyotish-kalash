using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Notifications;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>This phone's push registration.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/me/devices")]
[Authorize(Policy = AuthPolicies.UserOnly)]
[Produces("application/json")]
public sealed class DevicesController(MyNotificationService notifications) : ControllerBase
{
    /// <summary>Save (or refresh) this phone's FCM token. Call on every app start and when the language changes.</summary>
    [HttpPost]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<IActionResult> Register(RegisterDeviceRequest request, CancellationToken cancellationToken)
    {
        await notifications.RegisterDeviceAsync(User.GetSubjectId(), request, cancellationToken);
        return NoContent();
    }

    /// <summary>Forget a phone, e.g. on logout. Unknown tokens are ignored.</summary>
    [HttpDelete("{token}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Unregister(string token, CancellationToken cancellationToken)
    {
        await notifications.UnregisterDeviceAsync(User.GetSubjectId(), token, cancellationToken);
        return NoContent();
    }
}

/// <summary>My notification inbox and settings.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/me")]
[Authorize(Policy = AuthPolicies.UserOnly)]
[Produces("application/json")]
public sealed class MyNotificationsController(MyNotificationService notifications) : ControllerBase
{
    /// <summary>My notifications, newest first.</summary>
    [HttpGet("notifications")]
    [ProducesResponseType<PagedResult<NotificationDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<PagedResult<NotificationDto>>> List([FromQuery] MyNotificationsQuery query, CancellationToken cancellationToken) =>
        Ok(await notifications.ListAsync(User.GetSubjectId(), query, cancellationToken));

    /// <summary>How many are unread (for the badge).</summary>
    [HttpGet("notifications/unread-count")]
    [ProducesResponseType<UnreadCountDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<UnreadCountDto>> UnreadCount(CancellationToken cancellationToken) =>
        Ok(await notifications.UnreadCountAsync(User.GetSubjectId(), cancellationToken));

    /// <summary>Mark one as read.</summary>
    /// <response code="404">Not found (or not mine).</response>
    [HttpPost("notifications/{id:guid}/read")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<IActionResult> MarkRead(Guid id, CancellationToken cancellationToken)
    {
        await notifications.MarkReadAsync(User.GetSubjectId(), id, cancellationToken);
        return NoContent();
    }

    /// <summary>Mark all as read.</summary>
    [HttpPost("notifications/read-all")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> MarkAllRead(CancellationToken cancellationToken)
    {
        await notifications.MarkAllReadAsync(User.GetSubjectId(), cancellationToken);
        return NoContent();
    }

    /// <summary>Which categories I get. Marketing is off until switched on.</summary>
    [HttpGet("notification-settings")]
    [ProducesResponseType<NotificationSettingsDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationSettingsDto>> GetSettings(CancellationToken cancellationToken) =>
        Ok(await notifications.GetSettingsAsync(User.GetSubjectId(), cancellationToken));

    /// <summary>Save which categories I get.</summary>
    [HttpPut("notification-settings")]
    [ProducesResponseType<NotificationSettingsDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationSettingsDto>> SaveSettings(NotificationSettingsDto request, CancellationToken cancellationToken) =>
        Ok(await notifications.SaveSettingsAsync(User.GetSubjectId(), request, cancellationToken));
}

/// <summary>Announcements to all users or one language. Owner only; every send is audited.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/admin/announcements")]
[Authorize(Policy = AuthPolicies.OwnerOnly)]
[Produces("application/json")]
public sealed class AdminAnnouncementsController(AnnouncementService announcements) : ControllerBase
{
    /// <summary>Sent announcements, newest first.</summary>
    [HttpGet]
    [ProducesResponseType<PagedResult<AnnouncementDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<PagedResult<AnnouncementDto>>> List([FromQuery] AnnouncementsQuery query, CancellationToken cancellationToken) =>
        Ok(await announcements.ListAsync(query, cancellationToken));

    /// <summary>How many users and phones it would reach. Sends nothing.</summary>
    [HttpPost("preview")]
    [ProducesResponseType<AnnouncementPreviewDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<AnnouncementPreviewDto>> Preview(AnnouncementRequest request, CancellationToken cancellationToken) =>
        Ok(await announcements.PreviewAsync(request, cancellationToken));

    /// <summary>Send it now: an inbox entry for everyone in the audience who has the category on, and a push to their phones.</summary>
    [HttpPost]
    [ProducesResponseType<AnnouncementDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    public async Task<ActionResult<AnnouncementDto>> Send(AnnouncementRequest request, CancellationToken cancellationToken) =>
        Ok(await announcements.SendAsync(User.GetSubjectId(), request, cancellationToken));
}
