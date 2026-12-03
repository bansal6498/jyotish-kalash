import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { apiRequest } from '@/lib/api';

const healthSchema = z.object({ status: z.string(), version: z.string(), time: z.string() });
export type HealthResponse = z.infer<typeof healthSchema>;

export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => apiRequest('/health', healthSchema, { auth: false, signal }),
    retry: false,
  });
}
