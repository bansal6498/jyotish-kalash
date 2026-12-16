import { ZODIAC_SIGNS, type TransitTable, type ZodiacSign } from '@/features/astrology/types';
import type { StatusTone } from '@/theme/colors';

// Shani Sade Sati and Dhaiya from the Saturn transit table the API serves: sidereal (Lahiri) sign
// changes to the minute, retrograde re-entries included, plus stations. Signs are counted from the
// natal Moon sign (Moon sign = 1). Every instant here is UTC; use formatShaniDate to show one.

export type SadeSatiPhase = 1 | 2 | 3;
export type DhaiyaType = 'kantak' | 'ashtama';
export type ShaniTimelineStatus = 'past' | 'current' | 'upcoming';

/** Sign counted from the Moon (1–12) → Sade Sati phase: 12th rising, 1st peak, 2nd setting. */
export const SADE_SATI_HOUSES = { 12: 1, 1: 2, 2: 3 } as const satisfies Record<
  number,
  SadeSatiPhase
>;
/** Sign counted from the Moon → Dhaiya type: 4th Kantak, 8th Ashtama. */
export const DHAIYA_HOUSES = { 4: 'kantak', 8: 'ashtama' } as const satisfies Record<
  number,
  DhaiyaType
>;

export interface ShaniOptions {
  /** Lifetime timeline length from birth. */
  lifetimeYears: number;
  /**
   * A stay outside the signs that is shorter than this, between two stays inside, is a retrograde
   * loop: the cycle or Dhaiya continues across it instead of splitting in two.
   */
  maxLoopDays: number;
  /** Zone for formatShaniDate. */
  displayTimeZone: string;
}

export const DEFAULT_SHANI_OPTIONS: ShaniOptions = {
  lifetimeYears: 100,
  maxLoopDays: 400,
  displayTimeZone: 'Asia/Kolkata',
};

export const SHANI_REASONS = {
  sadeSatiPhase1: 'shani.reason.sadeSatiPhase1',
  sadeSatiPhase2: 'shani.reason.sadeSatiPhase2',
  sadeSatiPhase3: 'shani.reason.sadeSatiPhase3',
  sadeSatiPaused: 'shani.reason.sadeSatiPaused',
  kantak: 'shani.reason.kantak',
  ashtama: 'shani.reason.ashtama',
  dhaiyaPaused: 'shani.reason.dhaiyaPaused',
  none: 'shani.reason.none',
  retrograde: 'shani.reason.retrograde',
  outOfRange: 'shani.reason.outOfRange',
} as const;
/**
 * i18n key. The strings take {{saturnSign}}, {{moonSign}} (translated sign names) and {{house}}
 * (Saturn's sign counted from the Moon) from the status.
 */
export type ShaniReason = (typeof SHANI_REASONS)[keyof typeof SHANI_REASONS];

const PHASE_REASON = {
  1: SHANI_REASONS.sadeSatiPhase1,
  2: SHANI_REASONS.sadeSatiPhase2,
  3: SHANI_REASONS.sadeSatiPhase3,
} as const satisfies Record<SadeSatiPhase, ShaniReason>;

/** i18n keys for labels. */
export const sadeSatiPhaseKey = {
  1: 'shani.phase.1',
  2: 'shani.phase.2',
  3: 'shani.phase.3',
} as const satisfies Record<SadeSatiPhase, string>;

export const dhaiyaTypeKey = {
  kantak: 'shani.dhaiya.kantak',
  ashtama: 'shani.dhaiya.ashtama',
} as const satisfies Record<DhaiyaType, string>;

export const shaniTimelineStatusKey = {
  past: 'shani.timeline.past',
  current: 'shani.timeline.current',
  upcoming: 'shani.timeline.upcoming',
} as const satisfies Record<ShaniTimelineStatus, string>;

/** Status tag colours (theme statusTones). */
export const shaniTone = (active: boolean): StatusTone => (active ? 'doshaPresent' : 'noDosha');

/** One continuous stay of Saturn in a sign. */
export interface SaturnStay {
  sign: ZodiacSign;
  /** Sign counted from the Moon, 1–12. */
  house: number;
  start: Date;
  end: Date;
  /** Entered moving backwards (a retrograde re-entry). */
  enteredRetrograde: boolean;
}

export interface SadeSatiSegment extends SaturnStay {
  /** null = a retrograde loop back into the 11th or 3rd; the cycle is paused, not over. */
  phase: SadeSatiPhase | null;
}

export interface SadeSatiPhaseSpan {
  phase: SadeSatiPhase;
  /** First entry into the phase's sign. */
  start: Date;
  /** Final exit from it. */
  end: Date;
}

export interface SadeSatiCycle {
  /** First entry into the 12th sign. */
  start: Date;
  /** Final exit from the 2nd sign. */
  end: Date;
  phases: SadeSatiPhaseSpan[];
  /** Every stay in order, retrograde loops included. */
  segments: SadeSatiSegment[];
  status: ShaniTimelineStatus;
  /** The table starts or ends inside the cycle, so that end is the table's edge, not an ingress. */
  startsBeforeTable: boolean;
  endsAfterTable: boolean;
}

export interface DhaiyaSegment extends SaturnStay {
  /** false = a retrograde loop into a neighbouring sign; the Dhaiya is paused, not over. */
  inside: boolean;
}

export interface DhaiyaPeriod {
  type: DhaiyaType;
  /** First entry into the 4th / 8th sign. */
  start: Date;
  /** Final exit from it. */
  end: Date;
  segments: DhaiyaSegment[];
  status: ShaniTimelineStatus;
  startsBeforeTable: boolean;
  endsAfterTable: boolean;
}

export interface ShaniStatus {
  sadeSati: {
    active: boolean;
    phase: SadeSatiPhase | null;
    /** Inside a cycle but Saturn is on a retrograde loop out of the three signs. */
    paused: boolean;
    cycleStart: Date | null;
    cycleEnd: Date | null;
    /** The current stay in the phase's sign. */
    phaseStart: Date | null;
    phaseEnd: Date | null;
  };
  dhaiya: {
    active: boolean;
    type: DhaiyaType | null;
    paused: boolean;
    start: Date | null;
    end: Date | null;
  };
  /** null when checkDate is outside the table. */
  saturnSign: ZodiacSign | null;
  moonSign: ZodiacSign;
  /** Saturn's sign counted from the Moon, 1–12; null outside the table. */
  house: number | null;
  saturnRetrograde: boolean | null;
  reasons: ShaniReason[];
}

export interface ShaniTimeline {
  moonSign: ZodiacSign;
  from: Date;
  to: Date;
  /** Cycles and periods overlapping [from, to), by start. Bounds are not clipped to the range. */
  sadeSati: SadeSatiCycle[];
  dhaiya: DhaiyaPeriod[];
  /** False when the range reaches past the table; items beyond its edge are missing. */
  coversRange: boolean;
}

/** What the checks read. Pass birth for a lifetime timeline. */
export interface ShaniKundli {
  moonSign: ZodiacSign;
  /** Local wall-clock birth date/time of the birth place. A missing time counts as 12:00. */
  birth?: { birthDate: string; birthTime: string | null; timeZoneId: string };
}

export interface ShaniTimelineOptions extends Partial<Omit<ShaniOptions, 'displayTimeZone'>> {
  /** Range start; default the birth moment. */
  from?: Date;
  /** Range end; default from + lifetimeYears. */
  to?: Date;
  /** Splits past / current / upcoming; default now. */
  now?: Date;
}

const DAY_MS = 86_400_000;

export function signIndex(sign: ZodiacSign): number {
  const index = ZODIAC_SIGNS.indexOf(sign);
  if (index < 0) throw new RangeError(`Shani: unknown sign ${String(sign)}`);
  return index;
}

/** `sign` counted from `moonSign`, Moon sign = 1. */
export function houseFromMoon(sign: ZodiacSign, moonSign: ZodiacSign): number {
  return ((signIndex(sign) - signIndex(moonSign) + 12) % 12) + 1;
}

/** The sign `house` places from `moonSign` (house 1 = moonSign). */
export function signFromMoon(moonSign: ZodiacSign, house: number): ZodiacSign {
  return ZODIAC_SIGNS[(signIndex(moonSign) + house - 1 + 120) % 12] ?? moonSign;
}

/** The 12th, 1st and 2nd signs from the Moon (phases 1–3). */
export function sadeSatiSigns(moonSign: ZodiacSign): [ZodiacSign, ZodiacSign, ZodiacSign] {
  return [signFromMoon(moonSign, 12), moonSign, signFromMoon(moonSign, 2)];
}

/** The 4th (Kantak) and 8th (Ashtama) signs from the Moon. */
export function dhaiyaSigns(moonSign: ZodiacSign): { kantak: ZodiacSign; ashtama: ZodiacSign } {
  return { kantak: signFromMoon(moonSign, 4), ashtama: signFromMoon(moonSign, 8) };
}

const phaseOf = (house: number): SadeSatiPhase | null =>
  (SADE_SATI_HOUSES as Record<number, SadeSatiPhase | undefined>)[house] ?? null;
const dhaiyaOf = (house: number): DhaiyaType | null =>
  (DHAIYA_HOUSES as Record<number, DhaiyaType | undefined>)[house] ?? null;

function parseTime(value: string, what: string): number {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) throw new RangeError(`Shani: ${what} is not a date: ${value}`);
  return ms;
}

function readInstant(value: Date, what: string): number {
  const ms = value.getTime();
  if (!Number.isFinite(ms)) throw new RangeError(`Shani: ${what} is not a valid date`);
  return ms;
}

interface Stay {
  sign: ZodiacSign;
  start: number;
  end: number;
  enteredRetrograde: boolean;
}

interface Run<K> {
  key: K;
  first: number;
  last: number;
}

interface ForMoon {
  sadeSati: Run<'sadeSati'>[];
  dhaiya: Run<DhaiyaType>[];
}

interface Prepared {
  from: number;
  to: number;
  stays: Stay[];
  /** Stay start times, for binary search. */
  starts: number[];
  stationTimes: number[];
  stationRetro: boolean[];
  startRetrograde: boolean;
  byMoon: Map<ZodiacSign, ForMoon>;
}

const prepared = new WeakMap<TransitTable, Prepared>();

/** Parses the table once (cached per table object); every check after that is a lookup. */
function prepare(table: TransitTable): Prepared {
  const cached = prepared.get(table);
  if (cached) return cached;

  const from = parseTime(table.from, 'table start');
  const to = parseTime(table.to, 'table end');
  if (to <= from) throw new RangeError('Shani: the table ends before it starts');

  const stays: Stay[] = [];
  let current: Stay = { sign: table.startSign, start: from, end: to, enteredRetrograde: false };
  for (const ingress of table.ingresses) {
    const time = parseTime(ingress.time, 'ingress');
    if (time < current.start || time > to) throw new RangeError('Shani: ingresses out of order');
    if (ingress.sign === current.sign) continue;
    if (time > current.start) stays.push({ ...current, end: time });
    current = { sign: ingress.sign, start: time, end: to, enteredRetrograde: ingress.retrograde };
  }
  stays.push(current);

  const stations = table.stations
    .map((s) => ({ time: parseTime(s.time, 'station'), retrograde: s.retrograde }))
    .sort((a, b) => a.time - b.time);

  const result: Prepared = {
    from,
    to,
    stays,
    starts: stays.map((s) => s.start),
    stationTimes: stations.map((s) => s.time),
    stationRetro: stations.map((s) => s.retrograde),
    startRetrograde: table.startRetrograde,
    byMoon: new Map(),
  };
  prepared.set(table, result);
  return result;
}

/**
 * Groups stays whose key is set into runs. A single short stay with no key (or another key)
 * between two stays of the same key is a retrograde loop and joins the run.
 */
function group<K>(stays: Stay[], keyOf: (stay: Stay) => K | null, maxLoopMs: number): Run<K>[] {
  const runs: Run<K>[] = [];
  let i = 0;
  while (i < stays.length) {
    const first = stays[i];
    const key = first ? keyOf(first) : null;
    if (key === null) {
      i += 1;
      continue;
    }
    const run: Run<K> = { key, first: i, last: i };
    let j = i + 1;
    for (;;) {
      const stay = stays[j];
      if (!stay) break;
      if (keyOf(stay) === key) {
        run.last = j;
        j += 1;
        continue;
      }
      const back = stays[j + 1];
      if (back && keyOf(back) === key && stay.end - stay.start <= maxLoopMs) {
        run.last = j + 1;
        j += 2;
        continue;
      }
      break;
    }
    runs.push(run);
    i = run.last + 1;
  }
  return runs;
}

function forMoon(prep: Prepared, moonSign: ZodiacSign, maxLoopDays: number): ForMoon {
  const cacheKey = maxLoopDays === DEFAULT_SHANI_OPTIONS.maxLoopDays;
  const cached = cacheKey ? prep.byMoon.get(moonSign) : undefined;
  if (cached) return cached;

  const maxLoopMs = maxLoopDays * DAY_MS;
  const house = (s: Stay) => houseFromMoon(s.sign, moonSign);
  const result: ForMoon = {
    sadeSati: group(prep.stays, (s) => (phaseOf(house(s)) ? 'sadeSati' : null), maxLoopMs),
    dhaiya: group(prep.stays, (s) => dhaiyaOf(house(s)), maxLoopMs),
  };
  if (cacheKey) prep.byMoon.set(moonSign, result);
  return result;
}

/** Index of the last element ≤ value, or -1. */
function lastAtOrBefore(sorted: number[], value: number): number {
  let lo = 0;
  let hi = sorted.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if ((sorted[mid] ?? Infinity) <= value) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

function stayAt(prep: Prepared, t: number): number {
  if (t < prep.from || t >= prep.to) return -1;
  // An ingress moment belongs to the new sign.
  return lastAtOrBefore(prep.starts, t);
}

function retrogradeAt(prep: Prepared, t: number): boolean {
  const i = lastAtOrBefore(prep.stationTimes, t);
  return i < 0 ? prep.startRetrograde : (prep.stationRetro[i] ?? prep.startRetrograde);
}

function timelineStatus(start: number, end: number, now: number): ShaniTimelineStatus {
  if (end <= now) return 'past';
  return start <= now ? 'current' : 'upcoming';
}

function toStay(stay: Stay, moonSign: ZodiacSign): SaturnStay {
  return {
    sign: stay.sign,
    house: houseFromMoon(stay.sign, moonSign),
    start: new Date(stay.start),
    end: new Date(stay.end),
    enteredRetrograde: stay.enteredRetrograde,
  };
}

function runBounds(prep: Prepared, run: Run<unknown>) {
  const first = prep.stays[run.first];
  const last = prep.stays[run.last];
  if (!first || !last) throw new RangeError('Shani: run outside the table');
  return {
    start: first.start,
    end: last.end,
    startsBeforeTable: run.first === 0,
    endsAfterTable: run.last === prep.stays.length - 1,
  };
}

function buildCycle(
  prep: Prepared,
  run: Run<'sadeSati'>,
  moonSign: ZodiacSign,
  now: number,
): SadeSatiCycle {
  const bounds = runBounds(prep, run);
  const segments: SadeSatiSegment[] = [];
  for (const stay of prep.stays.slice(run.first, run.last + 1)) {
    const segment = { ...toStay(stay, moonSign), phase: null as SadeSatiPhase | null };
    segment.phase = phaseOf(segment.house);
    const previous = segments[segments.length - 1];
    // Back-to-back stays in one phase read as one.
    if (previous && previous.phase === segment.phase && previous.sign === segment.sign) {
      previous.end = segment.end;
    } else {
      segments.push(segment);
    }
  }

  const phases: SadeSatiPhaseSpan[] = [];
  for (const phase of [1, 2, 3] as const) {
    const inPhase = segments.filter((s) => s.phase === phase);
    const first = inPhase[0];
    const last = inPhase[inPhase.length - 1];
    if (first && last) phases.push({ phase, start: first.start, end: last.end });
  }

  return {
    start: new Date(bounds.start),
    end: new Date(bounds.end),
    phases,
    segments,
    status: timelineStatus(bounds.start, bounds.end, now),
    startsBeforeTable: bounds.startsBeforeTable,
    endsAfterTable: bounds.endsAfterTable,
  };
}

function buildDhaiya(
  prep: Prepared,
  run: Run<DhaiyaType>,
  moonSign: ZodiacSign,
  now: number,
): DhaiyaPeriod {
  const bounds = runBounds(prep, run);
  return {
    type: run.key,
    start: new Date(bounds.start),
    end: new Date(bounds.end),
    segments: prep.stays.slice(run.first, run.last + 1).map((stay) => {
      const segment = toStay(stay, moonSign);
      return { ...segment, inside: dhaiyaOf(segment.house) === run.key };
    }),
    status: timelineStatus(bounds.start, bounds.end, now),
    startsBeforeTable: bounds.startsBeforeTable,
    endsAfterTable: bounds.endsAfterTable,
  };
}

/** Sade Sati and Dhaiya at `checkDate` for a natal Moon sign. */
export function getShaniStatus(
  kundli: Pick<ShaniKundli, 'moonSign'>,
  checkDate: Date,
  table: TransitTable,
  options: Partial<Pick<ShaniOptions, 'maxLoopDays'>> = {},
): ShaniStatus {
  const { moonSign } = kundli;
  signIndex(moonSign);
  const t = readInstant(checkDate, 'checkDate');
  const prep = prepare(table);
  const maxLoopDays = options.maxLoopDays ?? DEFAULT_SHANI_OPTIONS.maxLoopDays;

  const status: ShaniStatus = {
    sadeSati: {
      active: false,
      phase: null,
      paused: false,
      cycleStart: null,
      cycleEnd: null,
      phaseStart: null,
      phaseEnd: null,
    },
    dhaiya: { active: false, type: null, paused: false, start: null, end: null },
    saturnSign: null,
    moonSign,
    house: null,
    saturnRetrograde: null,
    reasons: [],
  };

  const index = stayAt(prep, t);
  const stay = prep.stays[index];
  if (!stay) {
    status.reasons.push(SHANI_REASONS.outOfRange);
    return status;
  }

  const house = houseFromMoon(stay.sign, moonSign);
  status.saturnSign = stay.sign;
  status.house = house;
  status.saturnRetrograde = retrogradeAt(prep, t);

  const runs = forMoon(prep, moonSign, maxLoopDays);
  const within = (run: Run<unknown>) => run.first <= index && index <= run.last;

  const cycle = runs.sadeSati.find(within);
  if (cycle) {
    const bounds = runBounds(prep, cycle);
    const phase = phaseOf(house);
    status.sadeSati.cycleStart = new Date(bounds.start);
    status.sadeSati.cycleEnd = new Date(bounds.end);
    if (phase) {
      status.sadeSati.active = true;
      status.sadeSati.phase = phase;
      status.sadeSati.phaseStart = new Date(stay.start);
      status.sadeSati.phaseEnd = new Date(stay.end);
      status.reasons.push(PHASE_REASON[phase]);
    } else {
      status.sadeSati.paused = true;
      status.reasons.push(SHANI_REASONS.sadeSatiPaused);
    }
  }

  const dhaiya = runs.dhaiya.find(within);
  if (dhaiya) {
    const bounds = runBounds(prep, dhaiya);
    status.dhaiya.start = new Date(bounds.start);
    status.dhaiya.end = new Date(bounds.end);
    status.dhaiya.type = dhaiya.key;
    if (dhaiyaOf(house) === dhaiya.key) {
      status.dhaiya.active = true;
      status.reasons.push(SHANI_REASONS[dhaiya.key]);
    } else {
      status.dhaiya.paused = true;
      status.reasons.push(SHANI_REASONS.dhaiyaPaused);
    }
  }

  if (status.reasons.length === 0) status.reasons.push(SHANI_REASONS.none);
  if (status.saturnRetrograde) status.reasons.push(SHANI_REASONS.retrograde);
  return status;
}

/** Every Sade Sati cycle and Dhaiya overlapping the range (default: birth to birth + 100 years). */
export function getShaniTimeline(
  kundli: ShaniKundli,
  table: TransitTable,
  options: ShaniTimelineOptions = {},
): ShaniTimeline {
  const { moonSign } = kundli;
  signIndex(moonSign);
  const prep = prepare(table);
  const lifetimeYears = options.lifetimeYears ?? DEFAULT_SHANI_OPTIONS.lifetimeYears;
  const maxLoopDays = options.maxLoopDays ?? DEFAULT_SHANI_OPTIONS.maxLoopDays;

  let fromDate = options.from;
  if (!fromDate) {
    if (!kundli.birth) throw new RangeError('Shani: a timeline needs a birth moment or `from`');
    const { birthDate, birthTime, timeZoneId } = kundli.birth;
    fromDate = zonedTimeToUtc(birthDate, birthTime, timeZoneId);
  }
  const from = readInstant(fromDate, 'from');
  let to: number;
  if (options.to) {
    to = readInstant(options.to, 'to');
  } else {
    const end = new Date(from);
    end.setUTCFullYear(end.getUTCFullYear() + lifetimeYears);
    to = end.getTime();
  }
  if (to <= from) throw new RangeError('Shani: the range ends before it starts');
  const now = readInstant(options.now ?? new Date(), 'now');

  const runs = forMoon(prep, moonSign, maxLoopDays);
  const overlaps = (run: Run<unknown>) => {
    const b = runBounds(prep, run);
    return b.start < to && b.end > from;
  };

  return {
    moonSign,
    from: new Date(from),
    to: new Date(to),
    sadeSati: runs.sadeSati.filter(overlaps).map((r) => buildCycle(prep, r, moonSign, now)),
    dhaiya: runs.dhaiya.filter(overlaps).map((r) => buildDhaiya(prep, r, moonSign, now)),
    coversRange: from >= prep.from && to <= prep.to,
  };
}

const offsetFormatters = new Map<string, Intl.DateTimeFormat>();

/** The zone's UTC offset at `ms`, in ms (historical rules included). */
function zoneOffsetMs(ms: number, timeZone: string): number {
  let format = offsetFormatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    offsetFormatters.set(timeZone, format);
  }
  const parts = format.formatToParts(new Date(ms));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? NaN);
  const wall = Date.UTC(
    part('year'),
    part('month') - 1,
    part('day'),
    part('hour'),
    part('minute'),
    part('second'),
  );
  return wall - Math.floor(ms / 1000) * 1000;
}

/** A local wall-clock date ("YYYY-MM-DD") and time ("HH:mm[:ss]", null = 12:00) in an IANA zone → UTC. */
export function zonedTimeToUtc(date: string, time: string | null, timeZone: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [h = 12, min = 0, s = 0] = (time ?? '12:00:00').split(':').map(Number);
  if (y === undefined || m === undefined || d === undefined) {
    throw new RangeError(`Shani: bad birth date ${date}`);
  }
  const wall = Date.UTC(y, m - 1, d, h, min, s);
  if (!Number.isFinite(wall))
    throw new RangeError(`Shani: bad birth date/time ${date} ${String(time)}`);
  // Two passes settle the offset next to a DST change.
  let utc = wall - zoneOffsetMs(wall, timeZone);
  utc = wall - zoneOffsetMs(utc, timeZone);
  return new Date(utc);
}

const HALF_DAY_MS = 43_200_000;

/**
 * How an ingress instant reads as a calendar day, the way almanacs count: a sign holds a day when
 * Saturn is in it at local noon. 'start' = the first such day (an evening ingress starts the next
 * day), 'end' = the last such day (a 5 am exit ends the day before). Ranges show start..end.
 */
export type ShaniDayEdge = 'start' | 'end';

/** An instant as a local date (and time) for display, IST by default. `monthOnly` gives "Mar 2025". */
export function formatShaniDate(
  value: Date,
  language: string,
  {
    timeZone = DEFAULT_SHANI_OPTIONS.displayTimeZone,
    withTime = false,
    monthOnly = false,
    edge,
  }: { timeZone?: string; withTime?: boolean; monthOnly?: boolean; edge?: ShaniDayEdge } = {},
): string {
  const shown =
    edge && !withTime
      ? new Date(value.getTime() + (edge === 'start' ? 1 : -1) * HALF_DAY_MS)
      : value;
  return shown.toLocaleString(language === 'hi' ? 'hi-IN' : 'en-IN', {
    timeZone,
    ...(monthOnly ? {} : { day: 'numeric' }),
    month: 'short',
    year: 'numeric',
    ...(withTime && !monthOnly ? { hour: 'numeric', minute: '2-digit', hour12: true } : {}),
  });
}
