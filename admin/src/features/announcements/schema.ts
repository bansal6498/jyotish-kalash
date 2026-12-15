import { z } from 'zod';
import type { AnnouncementRequest } from '@/features/announcements/api';

export const TITLE_MAX = 80;
export const BODY_MAX = 300;

const title = z
  .string()
  .trim()
  .min(1, 'validation.required')
  .max(TITLE_MAX, 'validation.titleLength');
const body = z.string().trim().min(1, 'validation.required').max(BODY_MAX, 'validation.bodyLength');

export const announcementSchema = z.object({
  titleEn: title,
  titleHi: title,
  bodyEn: body,
  bodyHi: body,
  audience: z.enum(['all', 'language']),
  language: z.enum(['en', 'hi']),
  category: z.enum(['updates', 'marketing']),
});

export type AnnouncementValues = z.infer<typeof announcementSchema>;

export const DEFAULT_VALUES: AnnouncementValues = {
  titleEn: '',
  titleHi: '',
  bodyEn: '',
  bodyHi: '',
  audience: 'all',
  language: 'hi',
  category: 'updates',
};

export const ANNOUNCEMENT_FIELDS = [
  'titleEn',
  'titleHi',
  'bodyEn',
  'bodyHi',
  'audience',
  'language',
  'category',
] as const;

export function toRequest(values: AnnouncementValues): AnnouncementRequest {
  return {
    titleEn: values.titleEn.trim(),
    titleHi: values.titleHi.trim(),
    bodyEn: values.bodyEn.trim(),
    bodyHi: values.bodyHi.trim(),
    audience: values.audience,
    language: values.audience === 'language' ? values.language : null,
    category: values.category,
  };
}
