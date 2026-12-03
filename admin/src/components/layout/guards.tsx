import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { FullPageSpinner } from '@/components/common/states';
import { hasRole, useAuth } from '@/features/auth/authContext';
import type { AdminRole } from '@/features/auth/types';
import { NotFoundPage } from '@/pages/NotFoundPage';

/** Sends signed-out visitors to /login (and back here after signing in). */
export function RequireAuth({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const location = useLocation();

  if (auth.status === 'loading') return <FullPageSpinner />;
  if (auth.status === 'signedOut') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return children;
}

/** Pages limited to some roles look like they don't exist for other admins. The API enforces the same rule. */
export function RequireRole({
  roles,
  children,
}: {
  roles: readonly AdminRole[];
  children: ReactNode;
}) {
  const auth = useAuth();
  if (auth.status !== 'signedIn' || !hasRole(auth.admin, roles)) return <NotFoundPage />;
  return children;
}
