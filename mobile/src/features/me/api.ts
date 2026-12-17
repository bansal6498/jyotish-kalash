import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { File } from 'expo-file-system';
import { useEffect } from 'react';
import { z } from 'zod';
import { LANGUAGES } from '@/i18n';
import { ApiError, apiRequest } from '@/lib/api';
import { useSession, useSignedIn } from '@/stores/session';

import { GENDERS, type Gender } from '@/features/me/gender';

export { GENDERS, type Gender };

export const meSchema = z.object({
  id: z.string(),
  phoneNumber: z.string(),
  name: z.string().nullable(),
  email: z.string().nullable(),
  gender: z.enum(GENDERS).nullable(),
  preferredLanguage: z.enum(LANGUAGES),
  profileComplete: z.boolean(),
  photoUrl: z.string().nullable().optional(),
});
export type Me = z.infer<typeof meSchema>;

export interface UpdateMeRequest {
  name: string;
  email: string | null;
  gender: Gender | null;
  preferredLanguage: Me['preferredLanguage'];
}

export const meKeys = { me: ['me'] as const };

/** My account. Guests have none: the query stays idle (data undefined). */
export function useMe() {
  const signedIn = useSignedIn();
  const query = useQuery({
    queryKey: meKeys.me,
    queryFn: ({ signal }) => apiRequest('/me', meSchema, { signal }),
    enabled: signedIn,
    meta: { persist: true },
  });

  // Keep the session flag in sync with the server; log out a blocked user right away.
  const { data, error } = query;
  useEffect(() => {
    if (data && data.profileComplete !== useSession.getState().profileComplete) {
      void useSession.getState().setProfileComplete(data.profileComplete);
    }
  }, [data]);
  useEffect(() => {
    if (error instanceof ApiError && (error.code === 'user.blocked' || error.status === 401)) {
      void useSession.getState().signOut();
    }
  }, [error]);

  return query;
}

export function updateMe(request: UpdateMeRequest): Promise<Me> {
  return apiRequest('/me', meSchema, { method: 'PUT', body: request });
}

/** Uploads a picked image (local file uri) as my profile picture. */
export function useSetPhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (image: { uri: string }) => {
      // Expo's fetch cannot send React Native's { uri, name, type } form parts; a File is a real
      // Blob. The picker saves a JPEG/PNG, so the file's extension gives the right content type.
      const form = new FormData();
      form.append('file', new File(image.uri));
      return apiRequest('/me/photo', meSchema, { method: 'PUT', body: form });
    },
    onSuccess: (me) => queryClient.setQueryData(meKeys.me, me),
  });
}

export function useRemovePhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest('/me/photo', meSchema, { method: 'DELETE' }),
    onSuccess: (me) => queryClient.setQueryData(meKeys.me, me),
  });
}

export function useUpdateMe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateMe,
    onSuccess: (me) => {
      queryClient.setQueryData(meKeys.me, me);
    },
  });
}
