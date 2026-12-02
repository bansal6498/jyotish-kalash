import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminRole } from '@/features/auth/types';
import { apiRequest } from '@/lib/api';

export interface AdminAccount {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  astrologerId: string | null;
  isActive: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface CreateAdminRequest {
  name: string;
  email: string;
  role: AdminRole;
  password: string;
}

export const MIN_PASSWORD_LENGTH = 12;

const accountsKey = ['admin-accounts'] as const;

export function useAdminAccounts() {
  return useQuery({
    queryKey: accountsKey,
    queryFn: ({ signal }) => apiRequest<AdminAccount[]>('/admin/accounts', { signal }),
  });
}

export function useCreateAdmin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: CreateAdminRequest) =>
      apiRequest<AdminAccount>('/admin/accounts', { method: 'POST', body: request }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: accountsKey }),
  });
}

export function useSetAdminActive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      apiRequest<AdminAccount>(`/admin/accounts/${id}/${active ? 'activate' : 'deactivate'}`, {
        method: 'POST',
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: accountsKey }),
  });
}

export function useResetAdminPassword() {
  return useMutation({
    mutationFn: ({ id, password }: { id: string; password: string }) =>
      apiRequest<undefined>(`/admin/accounts/${id}/reset-password`, {
        method: 'POST',
        body: { password },
      }),
  });
}

/** A random 16-character password (no look-alike characters) for the owner to share privately. */
export function generatePassword(length = 16): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}
