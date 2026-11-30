using FirebaseAdmin;
using FirebaseAdmin.Auth;
using Google.Apis.Auth.OAuth2;
using JyotishKalash.Application.Auth;
using JyotishKalash.Application.Common;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Infrastructure.Auth;

/// <summary>
/// Verifies Firebase ID tokens with the Firebase Admin SDK
/// (<c>FirebaseAuth.VerifyIdTokenAsync(idToken, checkRevoked, cancellationToken)</c>).
/// Registered as a singleton: the SDK app is created once.
/// </summary>
public sealed partial class FirebaseTokenVerifier : IFirebaseTokenVerifier
{
    private const string PhoneNumberClaim = "phone_number";

    private readonly Lazy<FirebaseAuth> _auth;
    private readonly FirebaseOptions _options;
    private readonly ILogger<FirebaseTokenVerifier> _logger;

    public FirebaseTokenVerifier(IOptions<FirebaseOptions> options, ILogger<FirebaseTokenVerifier> logger)
    {
        ArgumentNullException.ThrowIfNull(options);
        _options = options.Value;
        _logger = logger;
        _auth = new Lazy<FirebaseAuth>(CreateAuth, LazyThreadSafetyMode.ExecutionAndPublication);
    }

    public async Task<FirebaseIdentity> VerifyAsync(string idToken, CancellationToken cancellationToken)
    {
        FirebaseToken token;
        try
        {
            token = await _auth.Value.VerifyIdTokenAsync(idToken, _options.CheckRevoked, cancellationToken);
        }
        catch (FirebaseAuthException ex) when (ex.AuthErrorCode is AuthErrorCode.ExpiredIdToken)
        {
            throw new UnauthorizedException("auth.firebase_token_expired", "Firebase ID token has expired.");
        }
        catch (FirebaseAuthException ex) when (ex.AuthErrorCode is AuthErrorCode.RevokedIdToken)
        {
            throw new UnauthorizedException("auth.firebase_token_revoked", "Firebase ID token has been revoked.");
        }
        catch (FirebaseAuthException ex) when (ex.AuthErrorCode is AuthErrorCode.CertificateFetchFailed)
        {
            // Our side / Google's side, not the caller's token: let it surface as a 500.
            LogCertificateFetchFailed(ex);
            throw;
        }
        catch (FirebaseAuthException ex)
        {
            LogInvalidToken(ex.AuthErrorCode);
            throw new UnauthorizedException("auth.firebase_token_invalid", "Firebase ID token is invalid.");
        }
        catch (ArgumentException)
        {
            // Malformed token string.
            throw new UnauthorizedException("auth.firebase_token_invalid", "Firebase ID token is invalid.");
        }

        var phone = token.Claims.TryGetValue(PhoneNumberClaim, out var value) ? value as string : null;
        return new FirebaseIdentity(token.Uid, phone);
    }

    private FirebaseAuth CreateAuth()
    {
        if (string.IsNullOrWhiteSpace(_options.ProjectId))
        {
            throw new InvalidOperationException("Firebase:ProjectId is not configured.");
        }

        var credential = string.IsNullOrWhiteSpace(_options.ServiceAccountJson)
            ? GoogleCredential.GetApplicationDefault()
            : CredentialFactory.FromJson<ServiceAccountCredential>(_options.ServiceAccountJson).ToGoogleCredential();

        var app = FirebaseApp.GetInstance(nameof(FirebaseTokenVerifier))
            ?? FirebaseApp.Create(new AppOptions { Credential = credential, ProjectId = _options.ProjectId }, nameof(FirebaseTokenVerifier));
        return FirebaseAuth.GetAuth(app);
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Firebase ID token rejected ({ErrorCode})")]
    private partial void LogInvalidToken(AuthErrorCode? errorCode);

    [LoggerMessage(Level = LogLevel.Error, Message = "Could not fetch Firebase public key certificates")]
    private partial void LogCertificateFetchFailed(Exception exception);
}
