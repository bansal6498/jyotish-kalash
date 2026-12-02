import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AuthContext, type AuthState } from '@/features/auth/authContext';
import type { AdminLoginResponse, AdminProfile } from '@/features/auth/types';
import { apiRequest } from '@/lib/api';
import { session } from '@/lib/session';

/** Holds the signed-in admin. On load, a stored refresh token is used to fetch /admin/me. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>(() =>
    session.hasSession() ? { status: 'loading' } : { status: 'signedOut' },
  );

  useEffect(
    () =>
      session.onEnded(() => {
        setState({ status: 'signedOut' });
        queryClient.clear();
      }),
    [queryClient],
  );

  // Restore the session after a reload.
  useEffect(() => {
    if (state.status !== 'loading') return;
    const controller = new AbortController();
    apiRequest<AdminProfile>('/admin/me', { signal: controller.signal })
      .then((admin) => {
        setState({ status: 'signedIn', admin });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        // Server down: still show the login page; a rejected token already ended the session.
        if (!(error instanceof DOMException)) setState({ status: 'signedOut' });
      });
    return () => {
      controller.abort();
    };
  }, [state.status]);

  const signIn = useCallback(async (email: string, password: string) => {
    const response = await apiRequest<AdminLoginResponse>('/admin/auth/login', {
      method: 'POST',
      body: { email, password },
      auth: false,
    });
    session.setTokens(response.tokens);
    setState({ status: 'signedIn', admin: response.admin });
  }, []);

  const signOut = useCallback(async () => {
    const refreshToken = session.refreshToken();
    if (refreshToken) {
      // Best effort: the local session ends even if the server can't be reached.
      await apiRequest('/admin/auth/logout', {
        method: 'POST',
        body: { refreshToken },
        auth: false,
      }).catch(() => undefined);
    }
    session.end();
  }, []);

  const value = useMemo(() => ({ ...state, signIn, signOut }), [state, signIn, signOut]);
  return <AuthContext value={value}>{children}</AuthContext>;
}
