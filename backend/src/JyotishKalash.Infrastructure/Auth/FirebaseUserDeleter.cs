using FirebaseAdmin.Auth;
using JyotishKalash.Application.Auth;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Infrastructure.Auth;

/// <summary>Deletes Firebase Auth users with the Admin SDK (<c>FirebaseAuth.DeleteUserAsync(uid, cancellationToken)</c>).</summary>
public sealed class FirebaseUserDeleter : IFirebaseUserDeleter
{
    private readonly Lazy<FirebaseAuth> _auth;

    public FirebaseUserDeleter(IOptions<FirebaseOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        var value = options.Value;
        _auth = new Lazy<FirebaseAuth>(() => FirebaseAuth.GetAuth(FirebaseAppProvider.GetOrCreate(value)), LazyThreadSafetyMode.ExecutionAndPublication);
    }

    public async Task DeleteAsync(string uid, CancellationToken cancellationToken)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(uid);
        try
        {
            await _auth.Value.DeleteUserAsync(uid, cancellationToken);
        }
        catch (FirebaseAuthException ex) when (ex.AuthErrorCode is AuthErrorCode.UserNotFound)
        {
            // Already gone (deleted in the console, or a retry): nothing left to remove.
        }
    }
}
