import { z } from 'zod';
import type { BirthProfile } from '@/features/birth-profiles/api';
import type { BirthInput, MatchParty } from '@/features/astrology/types';
import { findSameBirth } from '@/features/birth-profiles/sameBirth';
import { isFutureDate } from '@/lib/dates';

const placeSchema = z.object({
  placeName: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  timeZoneId: z.string(),
});

// Messages are i18n keys (see components/formErrors.ts). Mirrors the API's BirthDetailsRequest validator.
const partySchema = z
  .object({
    mode: z.enum(['saved', 'new']),
    profileId: z.string().nullable(),
    name: z.string().trim().max(100, 'validation.tooLong'),
    birthDate: z.string().nullable(),
    birthTime: z.string().nullable(),
    timeUnknown: z.boolean(),
    /** Also save these details as a birth profile (typed-in details only). */
    save: z.boolean(),
    place: placeSchema.nullable(),
  })
  .superRefine((v, ctx) => {
    if (v.mode === 'saved') {
      if (v.profileId === null)
        ctx.addIssue({ code: 'custom', path: ['profileId'], message: 'validation.required' });
      return;
    }
    if (v.name === '')
      ctx.addIssue({ code: 'custom', path: ['name'], message: 'validation.required' });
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

export const matchFormSchema = z
  .object({ boy: partySchema, girl: partySchema })
  .superRefine((v, ctx) => {
    if (v.boy.mode === 'saved' && v.girl.mode === 'saved' && v.boy.profileId === v.girl.profileId)
      ctx.addIssue({
        code: 'custom',
        path: ['girl', 'profileId'],
        message: 'validation.sameProfile',
      });
  });

export type MatchFormValues = z.input<typeof matchFormSchema>;
export type PartyValues = MatchFormValues['boy'];

export function toParty(v: PartyValues, gender: 'male' | 'female'): MatchParty {
  if (v.mode === 'saved') return { birthProfileId: v.profileId ?? '' };
  // The schema guarantees these are set; the fallbacks only satisfy the type checker.
  const place = v.place ?? { placeName: '', latitude: 0, longitude: 0, timeZoneId: '' };
  return {
    details: {
      name: v.name.trim(),
      gender,
      birthDate: v.birthDate ?? '',
      birthTime: v.timeUnknown ? null : v.birthTime,
      timeUnknown: v.timeUnknown,
      ...place,
    },
  };
}

function emptyParty(profile: BirthProfile | undefined): PartyValues {
  return {
    mode: profile ? 'saved' : 'new',
    profileId: profile?.id ?? null,
    name: '',
    birthDate: null,
    birthTime: null,
    timeUnknown: false,
    save: true,
    place: null,
  };
}

/** Saved profiles that can stand in for this side: male ones for the boy, female ones for the girl. */
export function profilesFor(who: 'boy' | 'girl', profiles: BirthProfile[]): BirthProfile[] {
  const gender = who === 'boy' ? 'male' : 'female';
  return profiles.filter((p) => p.gender === gender);
}

/** Starts with a saved male profile for the boy and a saved female one for the girl, when there are. */
export function defaultMatchForm(profiles: BirthProfile[]): MatchFormValues {
  return {
    boy: emptyParty(profilesFor('boy', profiles)[0]),
    girl: emptyParty(profilesFor('girl', profiles)[0]),
  };
}

/**
 * One side of a saved match, for the edit form: details filled in from the match, and the saved
 * profile picked when that side's person is one of them.
 */
export function partyFromInput(
  who: 'boy' | 'girl',
  input: BirthInput,
  profiles: BirthProfile[],
): PartyValues {
  const timeUnknown = input.birthTime === null;
  const saved = findSameBirth(profilesFor(who, profiles), { ...input, timeUnknown });
  const { placeName, latitude, longitude, timeZoneId } = input;
  return {
    mode: saved ? 'saved' : 'new',
    profileId: saved?.id ?? null,
    name: input.name,
    birthDate: input.birthDate,
    birthTime: input.birthTime,
    timeUnknown,
    save: false,
    place: { placeName, latitude, longitude, timeZoneId },
  };
}
