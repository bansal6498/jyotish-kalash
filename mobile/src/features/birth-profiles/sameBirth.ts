import type { BirthProfile } from '@/features/birth-profiles/api';

/** Places closer than this (degrees, about 100 m) are the same birth place. Mirrors the API. */
const SAME_PLACE_DEGREES = 0.001;

type BirthKey = Pick<
  BirthProfile,
  'name' | 'birthDate' | 'birthTime' | 'timeUnknown' | 'latitude' | 'longitude'
>;

const normalizeName = (name: string) => name.trim().split(/\s+/).join(' ').toLowerCase();

/**
 * The saved profile with the same birth (name ignoring case and spacing, date, time to the minute
 * or both unknown, place), whatever its label or language. Same rule as the API's duplicate check.
 */
export function findSameBirth(profiles: readonly BirthProfile[], details: BirthKey) {
  return profiles.find(
    (p) =>
      normalizeName(p.name) === normalizeName(details.name) &&
      p.birthDate === details.birthDate &&
      p.timeUnknown === details.timeUnknown &&
      (p.timeUnknown || p.birthTime?.slice(0, 5) === details.birthTime?.slice(0, 5)) &&
      Math.abs(p.latitude - details.latitude) < SAME_PLACE_DEGREES &&
      Math.abs(p.longitude - details.longitude) < SAME_PLACE_DEGREES,
  );
}
