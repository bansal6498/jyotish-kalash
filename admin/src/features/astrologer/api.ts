import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api';

/** Consultation languages the API accepts (ISO 639-1). */
export const CONSULTATION_LANGUAGES = [
  'hi',
  'en',
  'bn',
  'gu',
  'kn',
  'ml',
  'mr',
  'or',
  'pa',
  'sa',
  'ta',
  'te',
  'ur',
] as const;
export type ConsultationLanguage = (typeof CONSULTATION_LANGUAGES)[number];

export interface Astrologer {
  id: string;
  displayNameEn: string;
  displayNameHi: string;
  bioEn: string | null;
  bioHi: string | null;
  photoUrl: string | null;
  languages: string[];
  isActive: boolean;
}

export type UpdateAstrologerRequest = Omit<Astrologer, 'id' | 'isActive'>;

export interface UploadResult {
  url: string;
  contentType: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

const astrologerKey = ['astrologer'] as const;

export function useAstrologer() {
  return useQuery({
    queryKey: astrologerKey,
    queryFn: ({ signal }) => apiRequest<Astrologer>('/admin/astrologer', { signal }),
  });
}

export function useUpdateAstrologer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: UpdateAstrologerRequest) =>
      apiRequest<Astrologer>('/admin/astrologer', { method: 'PUT', body: request }),
    onSuccess: (astrologer) => {
      queryClient.setQueryData(astrologerKey, astrologer);
    },
  });
}

/** Uploads an image to Blob Storage through the API (resized server-side) and returns its public URL. */
export function uploadImage(file: File): Promise<UploadResult> {
  const body = new FormData();
  body.append('file', file);
  return apiRequest<UploadResult>('/admin/uploads', { method: 'POST', body });
}
