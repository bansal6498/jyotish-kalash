import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { apiRequest } from '@/lib/api';
import { GENDERS, meKeys, type Gender } from '@/features/me/api';
import { useSignedIn } from '@/stores/session';

export const MAX_BIRTH_PROFILES = 10;

export const birthProfileSchema = z.object({
  id: z.string(),
  label: z.string(),
  name: z.string(),
  gender: z.enum(GENDERS),
  birthDate: z.string(), // YYYY-MM-DD, local to the birth place
  birthTime: z.string().nullable(), // HH:mm:ss, local
  timeUnknown: z.boolean(),
  placeName: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  timeZoneId: z.string(),
  isPrimary: z.boolean(),
});
export type BirthProfile = z.infer<typeof birthProfileSchema>;

export interface BirthProfileRequest {
  name: string;
  gender: Gender;
  birthDate: string;
  birthTime: string | null;
  timeUnknown: boolean;
  placeName: string;
  latitude: number;
  longitude: number;
  timeZoneId: string;
  isPrimary: boolean;
}

export const birthProfileKeys = {
  all: ['birth-profiles'] as const,
};

/** My saved birth profiles. Guests have none: the query stays idle (data undefined). */
export function useBirthProfiles() {
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: birthProfileKeys.all,
    queryFn: ({ signal }) =>
      apiRequest('/me/birth-profiles', z.array(birthProfileSchema), { signal }),
    enabled: signedIn,
    meta: { persist: true },
  });
}

export function createBirthProfile(request: BirthProfileRequest): Promise<BirthProfile> {
  return apiRequest('/me/birth-profiles', birthProfileSchema, { method: 'POST', body: request });
}

function useInvalidate() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: birthProfileKeys.all }),
      // profileComplete depends on having a primary birth profile.
      queryClient.invalidateQueries({ queryKey: meKeys.me }),
      // Kundlis follow the birth details (the API recalculates them).
      queryClient.invalidateQueries({ queryKey: ['kundli'] }),
    ]);
}

export function useSaveBirthProfile(id: string | undefined) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (request: BirthProfileRequest) =>
      id
        ? apiRequest(`/me/birth-profiles/${id}`, birthProfileSchema, {
            method: 'PUT',
            body: request,
          })
        : createBirthProfile(request),
    onSuccess: invalidate,
  });
}

export function useDeleteBirthProfile() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => apiRequest(`/me/birth-profiles/${id}`, null, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}

/** Same request with only the primary flag changed (PUT replaces the whole profile). */
export function toRequest(
  profile: BirthProfile,
  isPrimary = profile.isPrimary,
): BirthProfileRequest {
  const { name, gender, birthDate, birthTime, timeUnknown, placeName } = profile;
  const { latitude, longitude, timeZoneId } = profile;
  return {
    name,
    gender,
    birthDate,
    birthTime,
    timeUnknown,
    placeName,
    latitude,
    longitude,
    timeZoneId,
    isPrimary,
  };
}
