using FirebaseAdmin;
using Google.Apis.Auth.OAuth2;

namespace JyotishKalash.Infrastructure.Auth;

/// <summary>The one Firebase Admin app of the API, shared by ID token verification and push notifications.</summary>
internal static class FirebaseAppProvider
{
    private const string AppName = "jyotishkalash-api";

    private static readonly Lock Gate = new();

    /// <summary>Whether a project is set up. Credentials are checked when the app is first used.</summary>
    public static bool IsConfigured(FirebaseOptions options) => !string.IsNullOrWhiteSpace(options.ProjectId);

    public static FirebaseApp GetOrCreate(FirebaseOptions options)
    {
        if (!IsConfigured(options))
        {
            throw new InvalidOperationException("Firebase:ProjectId is not configured.");
        }

        lock (Gate)
        {
            if (FirebaseApp.GetInstance(AppName) is { } existing)
            {
                return existing;
            }

            var credential = string.IsNullOrWhiteSpace(options.ServiceAccountJson)
                ? GoogleCredential.GetApplicationDefault()
                : CredentialFactory.FromJson<ServiceAccountCredential>(options.ServiceAccountJson).ToGoogleCredential();
            return FirebaseApp.Create(new AppOptions { Credential = credential, ProjectId = options.ProjectId }, AppName);
        }
    }
}
