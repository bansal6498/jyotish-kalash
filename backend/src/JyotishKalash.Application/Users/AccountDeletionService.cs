using System.Text.Json;
using JyotishKalash.Application.Auth;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Shop;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Auth;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Domain.Poojas;
using JyotishKalash.Domain.Shop;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace JyotishKalash.Application.Users;

/// <summary>Something paid for that is still in progress, which blocks account deletion.</summary>
/// <param name="Type"><c>consultation</c>, <c>shopOrder</c> or <c>pooja</c>.</param>
/// <param name="Id">Booking or order id.</param>
/// <param name="Number">Booking or order number shown to the user.</param>
public sealed record AccountOpenItem(string Type, Guid Id, string Number);

/// <summary>
/// Deletes a user's account (<c>DELETE /me</c>, Play Store account deletion). Personal data is deleted, or removed from
/// the records that must be kept for tax and accounting (orders, bookings, payments); the user row stays, anonymised and
/// soft-deleted, so those records keep a valid owner. Signing in again with the same phone creates a new, empty account.
/// </summary>
public sealed partial class AccountDeletionService(
    IAppDbContext db,
    RefreshTokenService refreshTokens,
    IFirebaseUserDeleter firebaseUsers,
    IAuditLogger audit,
    TimeProvider timeProvider,
    ILogger<AccountDeletionService> logger)
{
    /// <summary>Stored in place of the phone number and Firebase uid (deleted rows are outside the unique phone index).</summary>
    public const string DeletedMarker = "deleted";

    private const string Reason = "Account deleted.";

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    /// <summary>Lists what blocks deletion right now; empty when the account can be deleted.</summary>
    public async Task<IReadOnlyList<AccountOpenItem>> GetOpenItemsAsync(Guid userId, CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow();

        var consultations = await db.ConsultationBookings.AsNoTracking()
            .Where(b => b.UserId == userId && b.Status == BookingStatus.Confirmed && b.EndAt > now)
            .OrderBy(b => b.StartAt)
            .Select(b => new AccountOpenItem("consultation", b.Id, b.BookingNumber))
            .ToListAsync(cancellationToken);
        var orders = await db.ShopOrders.AsNoTracking()
            .Where(o => o.UserId == userId
                && (o.Status == ShopOrderStatus.Paid || o.Status == ShopOrderStatus.Packed || o.Status == ShopOrderStatus.Shipped))
            .OrderBy(o => o.CreatedAt)
            .Select(o => new AccountOpenItem("shopOrder", o.Id, o.OrderNumber))
            .ToListAsync(cancellationToken);
        var poojas = await db.PoojaBookings.AsNoTracking()
            .Where(b => b.UserId == userId
                && (b.Status == PoojaBookingStatus.AdvancePaid || b.Status == PoojaBookingStatus.FullyPaid || b.Status == PoojaBookingStatus.Scheduled))
            .OrderBy(b => b.CreatedAt)
            .Select(b => new AccountOpenItem("pooja", b.Id, b.BookingNumber))
            .ToListAsync(cancellationToken);

        return [.. consultations, .. orders, .. poojas];
    }

    /// <summary>The user deletes their own account (<c>DELETE /me</c>).</summary>
    /// <exception cref="ConflictException"><c>account.open_items</c>, with the blocking <c>items</c>.</exception>
    public async Task DeleteAsync(Guid userId, CancellationToken cancellationToken)
    {
        var user = await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        await DeleteCoreAsync(user, ActorType.User, userId, cancellationToken);
    }

    /// <summary>
    /// The owner deletes an account for a user who asked by email or WhatsApp (the public account-deletion page). Same rules
    /// as <see cref="DeleteAsync"/>; works for blocked users too. Audited with the owner as actor.
    /// </summary>
    /// <exception cref="NotFoundException">No such user, or already deleted.</exception>
    /// <exception cref="ConflictException"><c>account.open_items</c>, with the blocking <c>items</c>.</exception>
    public async Task DeleteByAdminAsync(Guid adminId, Guid userId, CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, cancellationToken)
            ?? throw new NotFoundException("User");
        await DeleteCoreAsync(user, ActorType.Admin, adminId, cancellationToken);
    }

    private async Task DeleteCoreAsync(User user, ActorType actorType, Guid actorId, CancellationToken cancellationToken)
    {
        var userId = user.Id;
        var open = await GetOpenItemsAsync(userId, cancellationToken);
        if (open.Count > 0)
        {
            throw new ConflictException("account.open_items",
                "Your account has bookings or orders in progress.",
                "Wait until they are completed, or cancel them, then delete your account. Contact support for help.")
            {
                Extensions = { ["items"] = open },
            };
        }

        var now = timeProvider.GetUtcNow();
        var firebaseUid = user.FirebaseUid;

        // Things that only exist for the user: deleted.
        var profiles = await db.BirthProfiles.Where(p => p.UserId == userId).ToListAsync(cancellationToken);
        var profileIds = profiles.Select(p => p.Id).ToList();
        db.Charts.RemoveRange(await db.Charts.Where(c => profileIds.Contains(c.BirthProfileId)).ToListAsync(cancellationToken));
        db.BirthProfiles.RemoveRange(profiles);
        db.Addresses.RemoveRange(await db.Addresses.Where(a => a.UserId == userId).ToListAsync(cancellationToken));
        db.MatchReports.RemoveRange(await db.MatchReports.Where(m => m.UserId == userId).ToListAsync(cancellationToken));
        db.DeviceTokens.RemoveRange(await db.DeviceTokens.Where(d => d.UserId == userId).ToListAsync(cancellationToken));
        db.Notifications.RemoveRange(await db.Notifications.Where(n => n.UserId == userId).ToListAsync(cancellationToken));
        db.NotificationPreferences.RemoveRange(await db.NotificationPreferences.Where(p => p.UserId == userId).ToListAsync(cancellationToken));
        db.WishlistItems.RemoveRange(await db.WishlistItems.Where(w => w.UserId == userId).ToListAsync(cancellationToken));
        db.ShopCartItems.RemoveRange(await db.ShopCartItems.Where(i => i.UserId == userId).ToListAsync(cancellationToken));

        // Records kept for accounts and tax: personal fields removed. Unpaid holds lapse, as they would on their own.
        var consultations = await db.ConsultationBookings.Where(b => b.UserId == userId).ToListAsync(cancellationToken);
        foreach (var booking in consultations)
        {
            booking.BirthProfileId = null;
            booking.Question = null;
            booking.MeetLink = null;
            booking.AdminNotes = null;
            if (booking.Status == BookingStatus.PendingPayment)
            {
                booking.Status = BookingStatus.Expired;
                booking.HoldExpiresAt = null;
                booking.CancelReason = Reason;
            }
        }

        var orders = await db.ShopOrders.Where(o => o.UserId == userId).ToListAsync(cancellationToken);
        foreach (var order in orders)
        {
            order.AddressSnapshotJson = AnonymiseAddress(order.AddressSnapshotJson);
            order.Notes = null;
            if (order.Status == ShopOrderStatus.PendingPayment)
            {
                order.Status = ShopOrderStatus.Expired;
            }
        }

        var poojas = await db.PoojaBookings.Where(b => b.UserId == userId).ToListAsync(cancellationToken);
        foreach (var booking in poojas)
        {
            booking.ParticipantsJson = "[]";
            booking.SankalpText = null;
            booking.AdminNotes = null;
            if (booking.Status == PoojaBookingStatus.PendingPayment)
            {
                booking.Status = PoojaBookingStatus.Expired;
            }
        }

        // The user row: no phone, name, email or Firebase link left; soft-deleted so it disappears from every query.
        user.PhoneNumber = DeletedMarker;
        user.FirebaseUid = DeletedMarker;
        user.Name = null;
        user.Email = null;
        user.Gender = null;
        user.PhotoUrl = null;
        user.LastLoginAt = null;
        user.IsDeleted = true;
        user.DeletedAt = now;

        await refreshTokens.RevokeAllAsync(TokenOwnerType.User, userId, cancellationToken);
        audit.Record(actorType, actorId, "account.delete", "User", userId.ToString(), new
        {
            birthProfiles = profiles.Count,
            consultations = consultations.Count,
            shopOrders = orders.Count,
            poojaBookings = poojas.Count,
        });
        await db.SaveChangesAsync(cancellationToken);

        // Last, outside the transaction: our data is already gone, so a Firebase failure must not undo the deletion.
        if (!string.IsNullOrWhiteSpace(firebaseUid) && firebaseUid != DeletedMarker)
        {
            try
            {
                await firebaseUsers.DeleteAsync(firebaseUid, cancellationToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                LogFirebaseDeleteFailed(ex, userId);
            }
        }
    }

    /// <summary>Keeps only the state (place of supply on GST invoices); everything that identifies the buyer goes.</summary>
    public static string AnonymiseAddress(string snapshotJson)
    {
        string state;
        try
        {
            state = JsonSerializer.Deserialize<AddressSnapshot>(snapshotJson, JsonOptions)?.State ?? string.Empty;
        }
        catch (JsonException)
        {
            state = string.Empty;
        }

        return JsonSerializer.Serialize(
            new AddressSnapshot(string.Empty, string.Empty, string.Empty, null, string.Empty, state, string.Empty, null), JsonOptions);
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Account {UserId} deleted, but its Firebase Auth user could not be deleted; remove it in the Firebase console")]
    private partial void LogFirebaseDeleteFailed(Exception exception, Guid userId);
}
