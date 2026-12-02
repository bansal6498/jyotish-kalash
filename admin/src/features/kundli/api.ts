import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api';
import type { KundliResponse } from '@/features/kundli/types';

export function useUserKundli(userId: string, birthProfileId: string) {
  return useQuery({
    queryKey: ['users', 'kundli', userId, birthProfileId],
    queryFn: ({ signal }) =>
      apiRequest<KundliResponse>(`/admin/users/${userId}/kundli/${birthProfileId}`, { signal }),
    staleTime: 5 * 60_000,
    retry: 1,
  });
}
