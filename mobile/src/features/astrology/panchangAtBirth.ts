import { wallTime, type BirthInput, type Panchang } from '@/features/astrology/types';
import { addDays } from '@/lib/dates';

/**
 * Which Panchang day a birth falls in: a Vedic day runs sunrise to sunrise, so a birth before
 * sunrise belongs to the day before. Returns that day's date (the birth date until it is known).
 */
export function panchangDate(birth: BirthInput, sameDay: Panchang | undefined): string {
  if (!birth.birthTime || !sameDay) return birth.birthDate;
  return birth.birthTime.slice(0, 5) < wallTime(sameDay.sunrise)
    ? addDays(birth.birthDate, -1)
    : birth.birthDate;
}

/**
 * Tithi running at the birth moment: the day's tithi (at sunrise), or the next one when the birth
 * is after it ends. Without a birth time, the tithi at sunrise.
 */
export function tithiAtBirth(birth: BirthInput, p: Panchang): number {
  const { number, endsAt } = p.tithi;
  if (!birth.birthTime || endsAt === null) return number;
  // Both are wall-clock times at the birth place, so they compare as strings.
  const moment = `${birth.birthDate}T${birth.birthTime.slice(0, 5)}`;
  return moment >= endsAt.slice(0, 16) ? (number % 30) + 1 : number;
}
