import { z } from 'zod';
import type { BirthDetailsRequest } from '@/features/astrology/types';
import { GENDERS } from '@/features/me/gender';
import { isFutureDate } from '@/lib/dates';

const placeSchema = z.object({
  placeName: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  timeZoneId: z.string(),
});

// Messages are i18n keys (see components/formErrors.ts). Mirrors the API's BirthDetailsRequest validator.
export const kundliFormSchema = z
  .object({
    name: z.string().trim().min(1, 'validation.required').max(100, 'validation.tooLong'),
    gender: z.enum(GENDERS),
    birthDate: z.string().nullable(),
    birthTime: z.string().nullable(),
    timeUnknown: z.boolean(),
    place: placeSchema.nullable(),
    save: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.birthDate === null) {
      ctx.addIssue({ code: 'custom', path: ['birthDate'], message: 'validation.dateRequired' });
    } else if (isFutureDate(v.birthDate)) {
      ctx.addIssue({ code: 'custom', path: ['birthDate'], message: 'validation.futureDate' });
    }
    if (!v.timeUnknown && v.birthTime === null)
      ctx.addIssue({ code: 'custom', path: ['birthTime'], message: 'validation.timeRequired' });
    if (v.place === null)
      ctx.addIssue({ code: 'custom', path: ['place'], message: 'validation.placeRequired' });
  });

export type KundliFormValues = z.input<typeof kundliFormSchema>;

export const emptyKundliForm: KundliFormValues = {
  name: '',
  gender: 'male',
  birthDate: null,
  birthTime: null,
  timeUnknown: false,
  place: null,
  save: true,
};

export function toBirthDetails(v: KundliFormValues): BirthDetailsRequest {
  // The schema guarantees these are set; the fallbacks only satisfy the type checker.
  const place = v.place ?? { placeName: '', latitude: 0, longitude: 0, timeZoneId: '' };
  return {
    name: v.name.trim(),
    gender: v.gender,
    birthDate: v.birthDate ?? '',
    birthTime: v.timeUnknown ? null : v.birthTime,
    timeUnknown: v.timeUnknown,
    ...place,
  };
}
