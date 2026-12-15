import { create } from 'zustand';
import { apiRequest, onSessionEnded } from '@/lib/api';
import { clearQueryCache } from '@/lib/queryClient';
import { setCrashReportingUser } from '@/lib/crashReporting';
import { tokenStore, type AuthTokens } from '@/lib/tokenStore';
import { firebaseSignOut } from '@/features/auth/phoneAuth';
import { forgetPushToken, unregisterThisDevice } from '@/features/notifications/device';
import { usePanchangPlace } from '@/stores/panchangPlace';
import { usePreferences } from '@/stores/preferences';

type SessionStatus = 'loading' | 'signedOut' | 'signedIn';

interface SessionState {
  status: SessionStatus;
  /** Has a name and a primary birth profile; until then the app shows profile setup. */
  profileComplete: boolean;
  bootstrap: () => Promise<void>;
  signIn: (tokens: AuthTokens, profileComplete: boolean) => Promise<void>;
  setProfileComplete: (profileComplete: boolean) => Promise<void>;
  signOut: () => Promise<void>;
  /** After DELETE /me: the server has revoked everything, so only local data is cleared. */
  endDeletedAccount: () => Promise<void>;
}

async function clearLocalSession() {
  usePanchangPlace.getState().setPlace(null); // a location; not kept after logout
  await Promise.allSettled([
    tokenStore.clear(),
    clearQueryCache(),
    firebaseSignOut(),
    forgetPushToken(), // Firebase stops sending to this phone
    setCrashReportingUser(null),
  ]);
}

export const useSession = create<SessionState>()((set) => ({
  status: 'loading',
  profileComplete: false,

  bootstrap: async () => {
    // A stored refresh token keeps the user logged in across restarts; an expired access
    // token is refreshed silently on the first API call.
    const stored = await tokenStore.load().catch(() => null);
    set(
      stored
        ? { status: 'signedIn', profileComplete: stored.profileComplete }
        : { status: 'signedOut', profileComplete: false },
    );
  },

  signIn: async (tokens, profileComplete) => {
    await clearQueryCache(); // never show a previous user's cached data
    await tokenStore.save({ tokens, profileComplete });
    usePreferences.getState().setGuest(false);
    set({ status: 'signedIn', profileComplete });
  },

  setProfileComplete: async (profileComplete) => {
    const current = tokenStore.current();
    if (current) await tokenStore.save({ ...current, profileComplete });
    set({ profileComplete });
  },

  signOut: async () => {
    // Best effort, one after the other: removing this phone's token may refresh the session, which
    // rotates the refresh token, so read it afterwards. Local logout happens even when offline.
    await unregisterThisDevice().catch(() => undefined);
    const refreshToken = tokenStore.current()?.tokens.refreshToken;
    if (refreshToken) {
      await apiRequest('/auth/logout', null, {
        method: 'POST',
        auth: false,
        body: { refreshToken },
      }).catch(() => undefined);
    }
    await clearLocalSession();
    set({ status: 'signedOut', profileComplete: false });
  },

  endDeletedAccount: async () => {
    await clearLocalSession();
    usePreferences.getState().setGuest(false);
    set({ status: 'signedOut', profileComplete: false });
  },
}));

// The API client ends the session when a refresh token is rejected (expired, revoked, blocked).
onSessionEnded(() => {
  void clearLocalSession();
  useSession.setState({ status: 'signedOut', profileComplete: false });
});

/** Logged in with an account. False for guests, who can only use what needs no account. */
export function useSignedIn(): boolean {
  return useSession((s) => s.status === 'signedIn');
}
