using System.Security.Claims;
using System.Text;
using JyotishKalash.Application.Auth;
using JyotishKalash.Domain.Admins;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace JyotishKalash.Infrastructure.Auth;

public sealed class JwtAccessTokenIssuer(IOptions<JwtOptions> jwtOptions, IOptions<AuthOptions> authOptions, TimeProvider timeProvider)
    : IAccessTokenIssuer
{
    private readonly JwtOptions _jwt = jwtOptions.Value;
    private readonly JsonWebTokenHandler _handler = new();

    public IssuedAccessToken IssueForUser(Guid userId) =>
        Issue(userId, [new Claim(AuthClaims.TokenUse, AuthClaims.UserToken)]);

    public IssuedAccessToken IssueForAdmin(AdminUser admin)
    {
        ArgumentNullException.ThrowIfNull(admin);

        List<Claim> claims =
        [
            new(AuthClaims.TokenUse, AuthClaims.AdminToken),
            new(AuthClaims.Role, admin.Role.ToString()),
        ];
        if (admin.AstrologerId is { } astrologerId)
        {
            claims.Add(new Claim(AuthClaims.AstrologerId, astrologerId.ToString()));
        }

        return Issue(admin.Id, claims);
    }

    public static SymmetricSecurityKey CreateKey(string signingKey) => new(Encoding.UTF8.GetBytes(signingKey));

    private IssuedAccessToken Issue(Guid subject, IEnumerable<Claim> claims)
    {
        var now = timeProvider.GetUtcNow();
        var expires = now.AddMinutes(authOptions.Value.AccessTokenMinutes);
        var identity = new ClaimsIdentity(claims);
        identity.AddClaim(new Claim(AuthClaims.Subject, subject.ToString()));
        identity.AddClaim(new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString("N")));

        var token = _handler.CreateToken(new SecurityTokenDescriptor
        {
            Issuer = _jwt.Issuer,
            Audience = _jwt.Audience,
            Subject = identity,
            IssuedAt = now.UtcDateTime,
            NotBefore = now.UtcDateTime,
            Expires = expires.UtcDateTime,
            SigningCredentials = new SigningCredentials(CreateKey(_jwt.SigningKey), SecurityAlgorithms.HmacSha256),
        });

        return new IssuedAccessToken(token, expires);
    }
}
