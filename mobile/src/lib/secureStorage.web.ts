// Web fallback for expo-secure-store, which has no web implementation.
//
// Security trade-off: browsers have no keystore, so the session (access + refresh token) is kept in
// localStorage. Unlike the Keychain/Keystore on native, any script running on this origin can read
// it, so an XSS bug would expose the refresh token. We accept this because the app renders no
// user-supplied HTML, the access token lives only 15 minutes and refresh tokens rotate on use.
// localStorage (not sessionStorage) is needed so a home-screen PWA on iOS stays signed in between
// launches; iOS may still evict it after weeks without use, which simply means logging in again.
// Moving the refresh token to an HttpOnly cookie would need API changes and is left for later.

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    // Storage disabled (e.g. some private-browsing modes): behave as signed out.
    return null;
  }
}

export const secureStorage = {
  getItem: (key: string): Promise<string | null> =>
    Promise.resolve(storage()?.getItem(key) ?? null),
  setItem: (key: string, value: string): Promise<void> => {
    storage()?.setItem(key, value);
    return Promise.resolve();
  },
  removeItem: (key: string): Promise<void> => {
    storage()?.removeItem(key);
    return Promise.resolve();
  },
};
