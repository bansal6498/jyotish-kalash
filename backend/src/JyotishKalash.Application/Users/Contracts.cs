using JyotishKalash.Domain.Common;

namespace JyotishKalash.Application.Users;

/// <summary>The signed-in user.</summary>
/// <param name="Id">User id.</param>
/// <param name="PhoneNumber">Verified phone number in E.164.</param>
/// <param name="Name">Full name; null until profile setup.</param>
/// <param name="Email">Optional email.</param>
/// <param name="Gender"><c>male</c>, <c>female</c> or <c>other</c>.</param>
/// <param name="PreferredLanguage"><c>en</c> or <c>hi</c>.</param>
/// <param name="ProfileComplete">True once the user has a name and a primary birth profile.</param>
/// <param name="PhotoUrl">Profile picture URL; null when none (the app shows the name's initial).</param>
public sealed record MeDto(Guid Id, string PhoneNumber, string? Name, string? Email, Gender? Gender, PreferredLanguage PreferredLanguage, bool ProfileComplete, string? PhotoUrl);

/// <summary>Replaces the editable profile fields.</summary>
/// <param name="Name">Full name, 2–100 characters.</param>
/// <param name="Email">Optional email.</param>
/// <param name="Gender"><c>male</c>, <c>female</c> or <c>other</c>.</param>
/// <param name="PreferredLanguage"><c>en</c> or <c>hi</c>.</param>
public sealed record UpdateMeRequest(string Name, string? Email, Gender? Gender, PreferredLanguage PreferredLanguage);

/// <param name="Id">Birth profile id.</param>
/// <param name="Label">Relationship label, e.g. Self, Spouse, Son.</param>
/// <param name="Name">Person's name.</param>
/// <param name="Gender"><c>male</c>, <c>female</c> or <c>other</c>.</param>
/// <param name="BirthDate">Local birth date (YYYY-MM-DD).</param>
/// <param name="BirthTime">Local birth time (HH:mm:ss); null when unknown.</param>
/// <param name="TimeUnknown">True if the birth time is not known.</param>
/// <param name="PlaceName">Birth place as shown to the user, e.g. "Kanpur, Uttar Pradesh".</param>
/// <param name="Latitude">Birth place latitude.</param>
/// <param name="Longitude">Birth place longitude.</param>
/// <param name="TimeZoneId">IANA time zone of the birth place, e.g. Asia/Kolkata.</param>
/// <param name="IsPrimary">Exactly one profile per user is primary (the user's own chart).</param>
public sealed record BirthProfileDto(
    Guid Id,
    string Label,
    string Name,
    Gender Gender,
    DateOnly BirthDate,
    TimeOnly? BirthTime,
    bool TimeUnknown,
    string PlaceName,
    double Latitude,
    double Longitude,
    string TimeZoneId,
    bool IsPrimary);

/// <summary>Create or replace a birth profile. Setting <c>isPrimary</c> to true moves the primary flag here;
/// the primary flag cannot be cleared directly (make another profile primary instead).</summary>
/// <param name="Label">Optional relationship label (no longer asked for in the app).</param>
/// <param name="Name">Person's name.</param>
/// <param name="Gender"><c>male</c>, <c>female</c> or <c>other</c>.</param>
/// <param name="BirthDate">Local birth date (YYYY-MM-DD).</param>
/// <param name="BirthTime">Local birth time (HH:mm or HH:mm:ss); required unless timeUnknown.</param>
/// <param name="TimeUnknown">True if the birth time is not known.</param>
/// <param name="PlaceName">Birth place as shown to the user.</param>
/// <param name="Latitude">-90 to 90.</param>
/// <param name="Longitude">-180 to 180.</param>
/// <param name="TimeZoneId">IANA time zone id.</param>
/// <param name="IsPrimary">Make this the primary profile.</param>
public sealed record BirthProfileRequest(
    string? Label,
    string Name,
    Gender Gender,
    DateOnly BirthDate,
    TimeOnly? BirthTime,
    bool TimeUnknown,
    string PlaceName,
    double Latitude,
    double Longitude,
    string TimeZoneId,
    bool IsPrimary);

/// <param name="Id">Address id.</param>
/// <param name="Name">Recipient name.</param>
/// <param name="Phone">Recipient mobile in E.164.</param>
/// <param name="Line1">House / flat, street.</param>
/// <param name="Line2">Area, locality.</param>
/// <param name="City">City.</param>
/// <param name="State">State.</param>
/// <param name="Pincode">6-digit PIN code.</param>
/// <param name="Landmark">Nearby landmark.</param>
/// <param name="IsDefault">Exactly one address per user is the default.</param>
public sealed record AddressDto(Guid Id, string Name, string Phone, string Line1, string? Line2, string City, string State, string Pincode, string? Landmark, bool IsDefault);

/// <summary>Create or replace an address. Setting <c>isDefault</c> moves the default flag here.</summary>
/// <param name="Name">Recipient name.</param>
/// <param name="Phone">Indian mobile, 10 digits (with or without +91).</param>
/// <param name="Line1">House / flat, street.</param>
/// <param name="Line2">Area, locality.</param>
/// <param name="City">City.</param>
/// <param name="State">State.</param>
/// <param name="Pincode">6-digit PIN code.</param>
/// <param name="Landmark">Nearby landmark.</param>
/// <param name="IsDefault">Make this the default address.</param>
public sealed record AddressRequest(string Name, string Phone, string Line1, string? Line2, string City, string State, string Pincode, string? Landmark, bool IsDefault);
