import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api';
import { useSession } from '@/stores/session';

export { openItemsFrom, type OpenItem } from '@/features/account/openItems';

/**
 * DELETE /me. The server removes personal data, revokes every session and this phone's push token,
 * so afterwards only the local session needs clearing (no logout call: the token is already revoked).
 */
export function useDeleteAccount() {
  return useMutation({
    mutationFn: () => apiRequest('/me', null, { method: 'DELETE' }),
    onSuccess: () => useSession.getState().endDeletedAccount(),
  });
}
