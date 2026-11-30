using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Users;

/// <summary>CRUD for a user's delivery addresses; exactly one is the default.</summary>
public sealed class AddressService(IAppDbContext db)
{
    public const int MaxPerUser = 20;

    public async Task<IReadOnlyList<AddressDto>> ListAsync(Guid userId, CancellationToken cancellationToken)
    {
        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var addresses = await LoadAsync(userId, cancellationToken);
        return addresses.OrderByDescending(a => a.IsDefault).ThenBy(a => a.CreatedAt).Select(ToDto).ToList();
    }

    public async Task<AddressDto> GetAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var address = await db.Addresses.FirstOrDefaultAsync(a => a.Id == id && a.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Address");
        return ToDto(address);
    }

    public async Task<AddressDto> CreateAsync(Guid userId, AddressRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var addresses = await LoadAsync(userId, cancellationToken);
        if (addresses.Count >= MaxPerUser)
        {
            throw new ConflictException("address.limit_reached", $"A user can have at most {MaxPerUser} addresses.");
        }

        var address = new Address
        {
            UserId = userId,
            Name = string.Empty,
            Phone = string.Empty,
            Line1 = string.Empty,
            City = string.Empty,
            State = string.Empty,
            Pincode = string.Empty,
        };
        Apply(address, request);
        db.Addresses.Add(address);
        addresses.Add(address);

        if (request.IsDefault)
        {
            SingleFlagRule.Choose(addresses, address, a => a.IsDefault, (a, v) => a.IsDefault = v);
        }

        SingleFlagRule.EnsureOne(addresses, a => a.IsDefault, (a, v) => a.IsDefault = v);
        await db.SaveChangesAsync(cancellationToken);
        return ToDto(address);
    }

    public async Task<AddressDto> UpdateAsync(Guid userId, Guid id, AddressRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var addresses = await LoadAsync(userId, cancellationToken);
        var address = addresses.FirstOrDefault(a => a.Id == id) ?? throw new NotFoundException("Address");

        Apply(address, request);
        if (request.IsDefault)
        {
            SingleFlagRule.Choose(addresses, address, a => a.IsDefault, (a, v) => a.IsDefault = v);
        }

        SingleFlagRule.EnsureOne(addresses, a => a.IsDefault, (a, v) => a.IsDefault = v);
        await db.SaveChangesAsync(cancellationToken);
        return ToDto(address);
    }

    public async Task DeleteAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var addresses = await LoadAsync(userId, cancellationToken);
        var address = addresses.FirstOrDefault(a => a.Id == id) ?? throw new NotFoundException("Address");

        db.Addresses.Remove(address);
        addresses.Remove(address);
        SingleFlagRule.EnsureOne(addresses, a => a.IsDefault, (a, v) => a.IsDefault = v);
        await db.SaveChangesAsync(cancellationToken);
    }

    private Task<List<Address>> LoadAsync(Guid userId, CancellationToken cancellationToken) =>
        db.Addresses.Where(a => a.UserId == userId).OrderBy(a => a.CreatedAt).ToListAsync(cancellationToken);

    private static void Apply(Address address, AddressRequest request)
    {
        address.Name = request.Name.Trim();
        address.Phone = PhoneNumbers.NormaliseIndianMobile(request.Phone)
            ?? throw new ArgumentException("Phone must be validated before calling the service.", nameof(request));
        address.Line1 = request.Line1.Trim();
        address.Line2 = string.IsNullOrWhiteSpace(request.Line2) ? null : request.Line2.Trim();
        address.City = request.City.Trim();
        address.State = request.State.Trim();
        address.Pincode = request.Pincode.Trim();
        address.Landmark = string.IsNullOrWhiteSpace(request.Landmark) ? null : request.Landmark.Trim();
    }

    public static AddressDto ToDto(Address a) =>
        new(a.Id, a.Name, a.Phone, a.Line1, a.Line2, a.City, a.State, a.Pincode, a.Landmark, a.IsDefault);
}
