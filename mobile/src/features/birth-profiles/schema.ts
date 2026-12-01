import { z } from 'zod';
import type { BirthProfile, BirthProfileRequest } from '@/features/birth-profiles/api';
import { GENDERS } from '@/features/me/gender';
import { isFutureDate } from '@/lib/dates';

const placeSchema = z.object({
  placeName: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  timeZoneId: z.string(),
});

// Messages are i18n keys (see components/formErrors.ts). Mirrors the API's validator.
export const birthProfileFormSchema = z
  .object({
    label: z.string().trim().min(1, 'validation.required').max(50, 'validation.tooLong'),
    name: z.string().trim().min(1, 'validation.required').max(100, 'validation.tooLong'),
    gender: z.enum(GENDERS, { message: 'validation.required' }).nullable(),
    birthDate: z.string().nullable(),
    birthTime: z.string().nullable(),
    timeUnknown: z.boolean(),
    place: placeSchema.nullable(),
    isPrimary: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.gender === null)
      ctx.addIssue({ code: 'custom', path: ['gender'], message: 'validation.required' });
    if (v.birthDate === null) {
      ctx.addIssue({ code: 'custom', path: ['birthDate'], message: 'validation.dateRequired' });
    } else if (isFutureDate(v.birthDate)) {
      ctx.addIssue({ code: 'custom', path: ['birthDate'], message: 'validation.futureDate' });
    }
    if (!v.timeUnknown && v.birthTime === null) {
      ctx.addIssue({ code: 'custom', path: ['birthTime'], message: 'validation.timeRequired' });
    }
    if (v.place === null)
      ctx.addIssue({ code: 'custom', path: ['place'], message: 'validation.placeRequired' });
  })
  .transform((v): BirthProfileRequest => {
    // superRefine guarantees these are set; the fallbacks only satisfy the type checker.
    const place = v.place ?? { placeName: '', latitude: 0, longitude: 0, timeZoneId: '' };
    return {
      label: v.label,
      name: v.name,
      gender: v.gender ?? 'other',
      birthDate: v.birthDate ?? '',
      birthTime: v.timeUnknown ? null : v.birthTime,
      timeUnknown: v.timeUnknown,
      ...place,
      isPrimary: v.isPrimary,
    };
  });

export type BirthProfileFormValues = z.input<typeof birthProfileFormSchema>;

export function emptyBirthProfileForm(
  overrides: Partial<BirthProfileFormValues> = {},
): BirthProfileFormValues {
  return {
    label: '',
    name: '',
    gender: null,
    birthDate: null,
    birthTime: null,
    timeUnknown: false,
    place: null,
    isPrimary: false,
    ...overrides,
  };
}

export function birthProfileToForm(p: BirthProfile): BirthProfileFormValues {
  return {
    label: p.label,
    name: p.name,
    gender: p.gender,
    birthDate: p.birthDate,
    birthTime: p.birthTime,
    timeUnknown: p.timeUnknown,
    place: {
      placeName: p.placeName,
      latitude: p.latitude,
      longitude: p.longitude,
      timeZoneId: p.timeZoneId,
    },
    isPrimary: p.isPrimary,
  };
}

/** API field name → form field, for server-side validation errors. */
export const birthProfileServerFields = {
  label: 'label',
  name: 'name',
  gender: 'gender',
  birthDate: 'birthDate',
  birthTime: 'birthTime',
  placeName: 'place',
  latitude: 'place',
  longitude: 'place',
  timeZoneId: 'place',
} as const;
