/**
 * Mulank and Bhagyank from a date of birth, the traditional way: add the digits again and again
 * until one digit (1–9) is left. No master-number exceptions (11, 22 and 33 reduce too).
 */

export type NumerologyNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export interface Reduction {
  /** The single digit (1–9). */
  value: NumerologyNumber;
  /** Each digit-sum step, e.g. 28 → [[2, 8], [1, 0]] for 2 + 8 = 10, 1 + 0 = 1. */
  steps: number[][];
}

export interface Numerology {
  mulank: Reduction;
  bhagyank: Reduction;
}

const digits = (n: number) => String(n).split('').map(Number);

/** Reduce digits to one digit, keeping each sum step. `start` holds at least one non-zero digit. */
function reduce(start: number[]): Reduction {
  const steps: number[][] = [];
  let current = start;
  for (;;) {
    const sum = current.reduce((a, b) => a + b, 0);
    steps.push(current);
    if (sum < 10) return { value: sum as NumerologyNumber, steps };
    current = digits(sum);
  }
}

/**
 * Parse "YYYY-MM-DD" (an optional time part after it is ignored) into a real calendar date.
 * Returns undefined for anything missing, malformed or impossible (31 Feb, month 13).
 */
export function parseBirthDate(
  value: string | null | undefined,
): { day: number; month: number; year: number } | undefined {
  const match = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim()) : null;
  if (!match) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < 1 || month < 1 || month > 12 || day < 1) return undefined;
  // Day 0 of the next month is the last day of this one (UTC, so no time-zone drift).
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day > daysInMonth ? undefined : { day, month, year };
}

/** Mulank from the day only; Bhagyank from every digit of DD/MM/YYYY. Undefined for a bad date. */
export function numerologyFor(birthDate: string | null | undefined): Numerology | undefined {
  const date = parseBirthDate(birthDate);
  if (!date) return undefined;
  const dd = String(date.day).padStart(2, '0');
  const mm = String(date.month).padStart(2, '0');
  const yyyy = String(date.year).padStart(4, '0');
  return {
    mulank: reduce(digits(date.day)),
    bhagyank: reduce(`${dd}${mm}${yyyy}`.split('').map(Number)),
  };
}

/**
 * The working, e.g. "2 + 8 = 10 → 1 + 0 = 1"; a single-digit day reads just "7".
 * Zeros are left out of a long sum (05/01/2000 → "5 + 1 + 2 = 8") while two terms remain.
 */
export function formatSteps(r: Reduction): string {
  return r.steps
    .map((step) => {
      if (step.length === 1) return String(step[0]);
      const nonZero = step.filter((d) => d !== 0);
      const terms = nonZero.length >= 2 ? nonZero : step;
      return `${terms.join(' + ')} = ${step.reduce((a, b) => a + b, 0)}`;
    })
    .join(' → ');
}

export interface NumberRelations {
  /** मित्र अंक */
  friendly: readonly NumerologyNumber[];
  /** शत्रु अंक */
  enemy: readonly NumerologyNumber[];
  /** सम अंक */
  neutral: readonly NumerologyNumber[];
}

/** The friendly, enemy and neutral numbers for each Mulank, as the astrologer's table gives them. */
export const MULANK_RELATIONS: Readonly<Record<NumerologyNumber, NumberRelations>> = {
  1: { friendly: [2, 3, 9], enemy: [8], neutral: [4, 5, 6, 7] },
  2: { friendly: [1, 3, 5], enemy: [], neutral: [4, 6, 7, 8, 9] },
  3: { friendly: [1, 2, 9], enemy: [6], neutral: [4, 5, 7, 8] },
  4: { friendly: [1, 5, 6, 7, 8], enemy: [2, 9], neutral: [3, 4] },
  5: { friendly: [1, 4, 6], enemy: [2], neutral: [3, 7, 8, 9] },
  6: { friendly: [4, 5, 7, 8], enemy: [1, 3], neutral: [2, 9] },
  7: { friendly: [1, 3, 4, 6], enemy: [2, 8, 9], neutral: [5] },
  8: { friendly: [3, 4, 5, 6, 7], enemy: [1, 2, 9], neutral: [] },
  9: { friendly: [1, 2, 3], enemy: [5], neutral: [4, 6, 7, 8] },
};

/** The relations row for a Mulank; undefined when there is no Mulank. */
export function relationsFor(mulank: NumerologyNumber | undefined): NumberRelations | undefined {
  return mulank === undefined ? undefined : MULANK_RELATIONS[mulank];
}
