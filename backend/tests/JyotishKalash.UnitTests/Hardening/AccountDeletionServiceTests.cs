using System.Text.Json;
using JyotishKalash.Application.Auth;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Shop;
using JyotishKalash.Application.Users;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Domain.Poojas;
using JyotishKalash.Domain.Shop;
using JyotishKalash.Domain.Users;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;

namespace JyotishKalash.UnitTests.Hardening;

public sealed class AccountDeletionServiceTests
{
    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;
    private readonly FakeTimeProvider _clock = TestDb.Clock();
    private readonly AppDbContext _db;
    private readonly FakeFirebaseUsers _firebase = new();
    private readonly AccountDeletionService _service;
    private readonly User _user;

    public AccountDeletionServiceTests()
    {
        _db = TestDb.Create(_clock);
        _user = new User { PhoneNumber = "+919876543210", FirebaseUid = "fb-uid-1", Name = "Ravi", Email = "ravi@example.com" };
        _db.Users.Add(_user);
        _db.SaveChanges();
        _service = new AccountDeletionService(_db, new RefreshTokenService(_db, _clock, Options.Create(new AuthOptions())), _firebase,
            new AuditLogger(_db, _clock), _clock, NullLogger<AccountDeletionService>.Instance);
    }

    private ConsultationBooking Consultation(BookingStatus status, int daysFromNow) => new()
    {
        BookingNumber = "C-" + Guid.NewGuid().ToString("N")[..6],
        UserId = _user.Id,
        StartAt = _clock.GetUtcNow().AddDays(daysFromNow),
        EndAt = _clock.GetUtcNow().AddDays(daysFromNow).AddMinutes(30),
        Status = status,
        Question = "Career?",
    };

    private ShopOrder Order(ShopOrderStatus status) => new()
    {
        OrderNumber = "S-" + Guid.NewGuid().ToString("N")[..6],
        UserId = _user.Id,
        Status = status,
        AddressSnapshotJson = JsonSerializer.Serialize(
            new AddressSnapshot("Ravi", "+919876543210", "12 MG Road", null, "Kanpur", "Uttar Pradesh", "208001", null), new JsonSerializerOptions(JsonSerializerDefaults.Web)),
        Notes = "Ring the bell",
    };

    private PoojaBooking Pooja(PoojaBookingStatus status) => new()
    {
        BookingNumber = "P-" + Guid.NewGuid().ToString("N")[..6],
        UserId = _user.Id,
        PoojaNameEnSnapshot = "Jaap",
        PoojaNameHiSnapshot = "जाप",
        PlaceNameEnSnapshot = "Ujjain",
        PlaceNameHiSnapshot = "उज्जैन",
        ParticipantsJson = """[{"name":"Ravi","gotra":"Kashyap"}]""",
        SankalpText = "Health",
        Status = status,
    };

    [Theory]
    [InlineData(BookingStatus.Confirmed, 2, true)]
    [InlineData(BookingStatus.Confirmed, -2, false)] // already over
    [InlineData(BookingStatus.PendingPayment, 2, false)] // unpaid hold
    [InlineData(BookingStatus.Completed, -2, false)]
    public async Task Only_a_confirmed_upcoming_consultation_blocks(BookingStatus status, int days, bool blocks)
    {
        _db.ConsultationBookings.Add(Consultation(status, days));
        await _db.SaveChangesAsync(_ct);

        Assert.Equal(blocks, (await _service.GetOpenItemsAsync(_user.Id, _ct)).Count == 1);
    }

    [Theory]
    [InlineData(ShopOrderStatus.Paid, true)]
    [InlineData(ShopOrderStatus.Packed, true)]
    [InlineData(ShopOrderStatus.Shipped, true)]
    [InlineData(ShopOrderStatus.PendingPayment, false)]
    [InlineData(ShopOrderStatus.Delivered, false)]
    [InlineData(ShopOrderStatus.Refunded, false)]
    public async Task Orders_block_until_delivered(ShopOrderStatus status, bool blocks)
    {
        _db.ShopOrders.Add(Order(status));
        await _db.SaveChangesAsync(_ct);

        Assert.Equal(blocks, (await _service.GetOpenItemsAsync(_user.Id, _ct)).Count == 1);
    }

    [Theory]
    [InlineData(PoojaBookingStatus.AdvancePaid, true)]
    [InlineData(PoojaBookingStatus.FullyPaid, true)]
    [InlineData(PoojaBookingStatus.Scheduled, true)]
    [InlineData(PoojaBookingStatus.PendingPayment, false)]
    [InlineData(PoojaBookingStatus.Completed, false)]
    [InlineData(PoojaBookingStatus.Cancelled, false)]
    public async Task Poojas_block_while_paid_and_not_performed(PoojaBookingStatus status, bool blocks)
    {
        _db.PoojaBookings.Add(Pooja(status));
        await _db.SaveChangesAsync(_ct);

        Assert.Equal(blocks, (await _service.GetOpenItemsAsync(_user.Id, _ct)).Count == 1);
    }

    [Fact]
    public async Task Open_items_refuse_deletion_and_change_nothing()
    {
        var order = Order(ShopOrderStatus.Shipped);
        _db.ShopOrders.Add(order);
        await _db.SaveChangesAsync(_ct);

        var ex = await Assert.ThrowsAsync<ConflictException>(() => _service.DeleteAsync(_user.Id, _ct));

        Assert.Equal("account.open_items", ex.Code);
        var item = Assert.Single(Assert.IsAssignableFrom<IReadOnlyList<AccountOpenItem>>(ex.Extensions["items"]));
        Assert.Equal(new AccountOpenItem("shopOrder", order.Id, order.OrderNumber), item);
        Assert.False((await _db.Users.SingleAsync(_ct)).IsDeleted);
        Assert.Empty(_firebase.Deleted);
    }

    [Fact]
    public async Task Deletion_scrubs_kept_records_and_lapses_unpaid_ones()
    {
        var unpaidHold = Consultation(BookingStatus.PendingPayment, 3);
        var unpaidOrder = Order(ShopOrderStatus.PendingPayment);
        var deliveredOrder = Order(ShopOrderStatus.Delivered);
        var unpaidPooja = Pooja(PoojaBookingStatus.PendingPayment);
        var donePooja = Pooja(PoojaBookingStatus.Completed);
        _db.AddRange(unpaidHold, unpaidOrder, deliveredOrder, unpaidPooja, donePooja);
        await _db.SaveChangesAsync(_ct);

        await _service.DeleteAsync(_user.Id, _ct);

        Assert.Equal(BookingStatus.Expired, unpaidHold.Status);
        Assert.Null(unpaidHold.Question);
        Assert.Equal(ShopOrderStatus.Expired, unpaidOrder.Status);
        Assert.Equal(ShopOrderStatus.Delivered, deliveredOrder.Status);
        Assert.Null(deliveredOrder.Notes);
        Assert.DoesNotContain("MG Road", deliveredOrder.AddressSnapshotJson, StringComparison.Ordinal);
        Assert.Equal(PoojaBookingStatus.Expired, unpaidPooja.Status);
        Assert.Equal(PoojaBookingStatus.Completed, donePooja.Status);
        Assert.Equal("[]", donePooja.ParticipantsJson);
        Assert.Null(donePooja.SankalpText);

        var row = await _db.Users.IgnoreQueryFilters().SingleAsync(_ct);
        Assert.True(row.IsDeleted);
        Assert.Equal(_clock.GetUtcNow(), row.DeletedAt);
        Assert.Equal(AccountDeletionService.DeletedMarker, row.PhoneNumber);
        Assert.Null(row.Name);
        Assert.Equal(["fb-uid-1"], _firebase.Deleted);
    }

    [Fact]
    public async Task A_Firebase_failure_does_not_undo_the_deletion()
    {
        _firebase.Fail = true;

        await _service.DeleteAsync(_user.Id, _ct);

        Assert.True((await _db.Users.IgnoreQueryFilters().SingleAsync(_ct)).IsDeleted);
    }

    [Fact]
    public void Anonymised_address_keeps_only_the_state()
    {
        var json = AccountDeletionService.AnonymiseAddress(Order(ShopOrderStatus.Paid).AddressSnapshotJson);
        var snapshot = JsonSerializer.Deserialize<AddressSnapshot>(json, new JsonSerializerOptions(JsonSerializerDefaults.Web))!;

        Assert.Equal(new AddressSnapshot(string.Empty, string.Empty, string.Empty, null, string.Empty, "Uttar Pradesh", string.Empty, null), snapshot);
        Assert.Equal(string.Empty, JsonSerializer.Deserialize<AddressSnapshot>(AccountDeletionService.AnonymiseAddress("broken"), new JsonSerializerOptions(JsonSerializerDefaults.Web))!.State);
    }

    private sealed class FakeFirebaseUsers : IFirebaseUserDeleter
    {
        public List<string> Deleted { get; } = [];

        public bool Fail { get; set; }

        public Task DeleteAsync(string uid, CancellationToken cancellationToken)
        {
            if (Fail)
            {
                throw new InvalidOperationException("Firebase:ProjectId is not configured.");
            }

            Deleted.Add(uid);
            return Task.CompletedTask;
        }
    }
}
