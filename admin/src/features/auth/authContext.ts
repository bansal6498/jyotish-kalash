import { createContext, use } from 'react';
import type { AdminProfile, AdminRole } from '@/features/auth/types';

export type AuthState =
  { status: 'loading' } | { status: 'signedOut' } | { status: 'signedIn'; admin: AdminProfile };

export type AuthContextValue = AuthState & {
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = use(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}

/** The signed-in admin. Only call below <RequireAuth>. */
export function useAdmin(): AdminProfile {
  const auth = useAuth();
  if (auth.status !== 'signedIn') throw new Error('useAdmin needs a signed-in admin');
  return auth.admin;
}

export function hasRole(admin: AdminProfile, roles: readonly AdminRole[] | undefined): boolean {
  return roles === undefined || roles.includes(admin.role);
}
