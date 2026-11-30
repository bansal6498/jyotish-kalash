import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/api';

export interface HealthResponse {
  status: string;
  version: string;
  time: string;
}

function isHealthResponse(value: unknown): value is HealthResponse {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.status === 'string' && typeof v.version === 'string' && typeof v.time === 'string'
  );
}

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const body = await apiGet('/api/v1/health', signal);
  if (!isHealthResponse(body)) {
    throw new Error('Unexpected health response shape');
  }
  return body;
}

export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => fetchHealth(signal),
  });
}
