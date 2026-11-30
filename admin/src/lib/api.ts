import { env } from '@/lib/env';

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = 'ApiError';
  }
}

export async function apiGet(path: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(`${env.apiBaseUrl}${path}`, {
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new ApiError(response.status, `GET ${path} failed with ${String(response.status)}`);
  }

  return response.json() as Promise<unknown>;
}
