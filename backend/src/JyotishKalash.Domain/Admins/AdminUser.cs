using JyotishKalash.Domain.Common;

namespace JyotishKalash.Domain.Admins;

public enum AdminRole
{
    Owner,
    Astrologer,
}

/// <summary>A web-admin account (email + password).</summary>
public sealed class AdminUser : Entity
{
    public required string Name { get; set; }

    /// <summary>Stored lower-case.</summary>
    public required string Email { get; set; }

    public AdminRole Role { get; set; }

    /// <summary>Set for <see cref="AdminRole.Astrologer"/> accounts.</summary>
    public Guid? AstrologerId { get; set; }

    /// <summary>ASP.NET Identity <c>PasswordHasher</c> hash.</summary>
    public string PasswordHash { get; set; } = string.Empty;

    public bool IsActive { get; set; } = true;

    public DateTimeOffset? LastLoginAt { get; set; }

    /// <summary>Wrong passwords in a row since the last successful sign-in or lock.</summary>
    public int FailedLoginCount { get; set; }

    /// <summary>Sign-in is refused until this time, even with the right password.</summary>
    public DateTimeOffset? LockedUntil { get; set; }

    public bool IsLocked(DateTimeOffset now) => LockedUntil is { } until && until > now;

    /// <summary>Counts a wrong password; returns true when this one locked the account.</summary>
    public bool RecordFailedLogin(DateTimeOffset now)
    {
        FailedLoginCount++;
        if (FailedLoginCount < AdminLockout.MaxFailedAttempts)
        {
            return false;
        }

        FailedLoginCount = 0;
        LockedUntil = now.Add(AdminLockout.LockDuration);
        return true;
    }

    public void ClearFailedLogins()
    {
        FailedLoginCount = 0;
        LockedUntil = null;
    }
}

/// <summary>Admin sign-in lockout: a few wrong passwords in a row lock the account for a while.</summary>
public static class AdminLockout
{
    public const int MaxFailedAttempts = 5;

    public static readonly TimeSpan LockDuration = TimeSpan.FromMinutes(15);
}
