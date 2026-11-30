namespace JyotishKalash.Application.Auth;

/// <summary>Exchange a Firebase ID token (from phone OTP sign-in on the device) for our tokens.</summary>
/// <param name="IdToken">Firebase ID token from <c>getIdToken()</c>.</param>
public sealed record FirebaseLoginRequest(string IdToken);

/// <param name="RefreshToken">The refresh token from the last login or refresh.</param>
public sealed record RefreshRequest(string RefreshToken);

/// <param name="RefreshToken">The refresh token to revoke.</param>
public sealed record LogoutRequest(string RefreshToken);

/// <param name="Email">Admin email.</param>
/// <param name="Password">Admin password.</param>
public sealed record AdminLoginRequest(string Email, string Password);

/// <summary>Access + refresh token pair. Send the access token as <c>Authorization: Bearer</c>.</summary>
/// <param name="AccessToken">JWT, valid for 15 minutes.</param>
/// <param name="AccessTokenExpiresAt">UTC expiry of the access token.</param>
/// <param name="RefreshToken">Opaque token, valid for 30 days, single use (rotated on refresh).</param>
/// <param name="RefreshTokenExpiresAt">UTC expiry of the refresh token.</param>
public sealed record AuthTokens(string AccessToken, DateTimeOffset AccessTokenExpiresAt, string RefreshToken, DateTimeOffset RefreshTokenExpiresAt);

/// <param name="Tokens">Our access + refresh tokens.</param>
/// <param name="IsNewUser">True when this login created the account.</param>
/// <param name="ProfileComplete">False until the user has a name and a primary birth profile; the app shows profile setup.</param>
public sealed record FirebaseLoginResponse(AuthTokens Tokens, bool IsNewUser, bool ProfileComplete);

/// <param name="Tokens">Our access + refresh tokens.</param>
/// <param name="Admin">The signed-in admin.</param>
public sealed record AdminLoginResponse(AuthTokens Tokens, AdminProfileDto Admin);

/// <param name="Id">Admin id.</param>
/// <param name="Name">Display name.</param>
/// <param name="Email">Login email.</param>
/// <param name="Role"><c>owner</c> or <c>astrologer</c>.</param>
/// <param name="AstrologerId">Linked astrologer for astrologer admins.</param>
public sealed record AdminProfileDto(Guid Id, string Name, string Email, Domain.Admins.AdminRole Role, Guid? AstrologerId);
