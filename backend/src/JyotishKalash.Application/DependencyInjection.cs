using FluentValidation;
using JyotishKalash.Application.Admin;
using JyotishKalash.Application.Astrologers;
using JyotishKalash.Application.Auth;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Places;
using JyotishKalash.Application.Settings;
using JyotishKalash.Application.Uploads;
using JyotishKalash.Application.Users;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace JyotishKalash.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<AuthOptions>()
            .Bind(configuration.GetSection(AuthOptions.SectionName))
            .Validate(o => o.AccessTokenMinutes is > 0 and <= 60 && o.RefreshTokenDays is > 0 and <= 90, "Invalid Auth token lifetimes.")
            .ValidateOnStart();

        services.AddValidatorsFromAssemblyContaining<RefreshTokenService>(includeInternalTypes: false);

        services.AddScoped<IAuditLogger, AuditLogger>();
        services.AddScoped<RefreshTokenService>();
        services.AddScoped<UserAuthService>();
        services.AddScoped<AdminAuthService>();
        services.AddScoped<MeService>();
        services.AddScoped<BirthProfileService>();
        services.AddScoped<AddressService>();
        services.AddScoped<PlaceSearchService>();
        services.AddScoped<AdminUsersService>();
        services.AddScoped<AdminAccountsService>();
        services.AddScoped<AdminAstrologerService>();
        services.AddScoped<AppSettingsService>();
        services.AddScoped<AuditLogService>();
        services.AddScoped<UploadService>();
        return services;
    }
}
