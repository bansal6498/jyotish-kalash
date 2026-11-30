using FluentValidation;
using JyotishKalash.Application.Common;

namespace JyotishKalash.Application.Users;

public sealed class UpdateMeRequestValidator : AbstractValidator<UpdateMeRequest>
{
    public UpdateMeRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().Length(2, 100);
        RuleFor(x => x.Email).EmailAddress().MaximumLength(256).When(x => !string.IsNullOrEmpty(x.Email));
        RuleFor(x => x.Gender).IsInEnum();
        RuleFor(x => x.PreferredLanguage).IsInEnum();
    }
}

public sealed class BirthProfileRequestValidator : AbstractValidator<BirthProfileRequest>
{
    public BirthProfileRequestValidator(TimeProvider timeProvider)
    {
        RuleFor(x => x.Label).NotEmpty().MaximumLength(50);
        RuleFor(x => x.Name).NotEmpty().MaximumLength(100);
        RuleFor(x => x.Gender).IsInEnum();
        RuleFor(x => x.BirthDate)
            .GreaterThanOrEqualTo(new DateOnly(1900, 1, 1))
            // Allow "today" in any time zone: compare with tomorrow in UTC.
            .LessThanOrEqualTo(_ => DateOnly.FromDateTime(timeProvider.GetUtcNow().UtcDateTime).AddDays(1))
            .WithMessage("Birth date cannot be in the future.");
        RuleFor(x => x.BirthTime).NotNull().When(x => !x.TimeUnknown)
            .WithMessage("Birth time is required unless timeUnknown is true.");
        RuleFor(x => x.PlaceName).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Latitude).InclusiveBetween(-90, 90);
        RuleFor(x => x.Longitude).InclusiveBetween(-180, 180);
        RuleFor(x => x.TimeZoneId).NotEmpty().MaximumLength(64)
            .Must(TimeZones.IsIanaId).WithMessage("Time zone must be an IANA id such as Asia/Kolkata.");
    }
}

public sealed class AddressRequestValidator : AbstractValidator<AddressRequest>
{
    public AddressRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(100);
        RuleFor(x => x.Phone).NotEmpty()
            .Must(p => PhoneNumbers.NormaliseIndianMobile(p) is not null)
            .WithMessage("Phone must be a 10-digit Indian mobile number.");
        RuleFor(x => x.Line1).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Line2).MaximumLength(200);
        RuleFor(x => x.City).NotEmpty().MaximumLength(100);
        RuleFor(x => x.State).NotEmpty().MaximumLength(100);
        RuleFor(x => x.Pincode).NotEmpty().Matches(@"^[1-9][0-9]{5}$").WithMessage("Pincode must be 6 digits.");
        RuleFor(x => x.Landmark).MaximumLength(200);
    }
}
