/**
 * Admin session. The access token (15 min) lives in memory only; the refresh token (30 days, single use) is kept in
 * localStorage so a page reload or a new tab stays signed in. Signing out (or a rejected refresh) clears both.
 */

export interface AuthTokens {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
}

const REFRESH_KEY = 'jk.admin.refreshToken';

let access: { value: string; expiresAt: number } | null = null;
const endedListeners = new Set<() => void>();

export const session = {
  accessToken: () => access,

  refreshToken: (): string | null => localStorage.getItem(REFRESH_KEY),

  hasSession: (): boolean => localStorage.getItem(REFRESH_KEY) !== null,

  setTokens(tokens: AuthTokens) {
    access = { value: tokens.accessToken, expiresAt: Date.parse(tokens.accessTokenExpiresAt) };
    localStorage.setItem(REFRESH_KEY, tokens.refreshToken);
  },

  /** Forget the tokens and tell listeners (the auth provider signs out and clears cached data). */
  end() {
    const had = access !== null || localStorage.getItem(REFRESH_KEY) !== null;
    access = null;
    localStorage.removeItem(REFRESH_KEY);
    if (had) {
      endedListeners.forEach((listener) => {
        listener();
      });
    }
  },

  onEnded(listener: () => void): () => void {
    endedListeners.add(listener);
    return () => endedListeners.delete(listener);
  },
};

// Another tab signed out (its storage change removes the refresh token): sign out here too.
window.addEventListener('storage', (event) => {
  if (event.key === REFRESH_KEY && event.newValue === null) session.end();
});
