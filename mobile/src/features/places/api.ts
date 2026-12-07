import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { apiRequest } from '@/lib/api';

export const placeSchema = z.object({
  id: z.number(),
  name: z.string(),
  district: z.string().nullable(),
  state: z.string().nullable(),
  country: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  timeZoneId: z.string(),
  displayName: z.string(),
});
export type Place = z.infer<typeof placeSchema>;

const MIN_QUERY_LETTERS = 2;

/** The API needs at least 2 letters in the place part (before any comma). */
export function isSearchable(query: string): boolean {
  return (query.split(',')[0] ?? '').replace(/[^\p{L}]/gu, '').length >= MIN_QUERY_LETTERS;
}

export function usePlaceSearch(query: string) {
  const q = query.trim();
  return useQuery({
    queryKey: ['places', q.toLowerCase()],
    queryFn: ({ signal }) =>
      apiRequest(`/places/search?q=${encodeURIComponent(q)}&limit=15`, z.array(placeSchema), {
        signal,
        auth: 'optional', // guests pick birth places too
      }),
    enabled: isSearchable(q),
    staleTime: 60 * 60 * 1000,
    placeholderData: keepPreviousData,
  });
}
