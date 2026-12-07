import type { Planet } from '@/features/astrology/types';
import type { StatusTone } from '@/theme/colors';

// Kaal Sarp Dosh from the D1 chart the API already returns (sidereal 0–360 longitudes, Lahiri,
// mean node, whole-sign houses from the lagna). Works on exact degrees, not signs.

/** The seven planets that must sit on one side of the Rahu–Ketu axis. */
export const KAAL_SARP_PLANETS = [
  'sun',
  'moon',
  'mars',
  'mercury',
  'jupiter',
  'venus',
  'saturn',
] as const satisfies readonly Planet[];
export type KaalSarpPlanet = (typeof KAAL_SARP_PLANETS)[number];

/** Type by Rahu's house in D1: index 0 = house 1. */
export const KAAL_SARP_TYPES = [
  'anant',
  'kulik',
  'vasuki',
  'shankhpal',
  'padma',
  'mahapadma',
  'takshak',
  'karkotak',
  'shankhachood',
  'ghatak',
  'vishdhar',
  'sheshnag',
] as const;
export type KaalSarpType = (typeof KAAL_SARP_TYPES)[number];

export type KaalSarpStatus = 'full' | 'partial' | 'none';
/** rahuToKetu = Arc A (zodiac order from Rahu to Ketu); ketuToRahu = Arc B. */
export type KaalSarpArc = 'rahuToKetu' | 'ketuToRahu';
export type KaalSarpDirection = 'udit' | 'anudit';

export const KAAL_SARP_REASONS = {
  allInRahuToKetu: 'kaalSarp.reason.allInRahuToKetu',
  allInKetuToRahu: 'kaalSarp.reason.allInKetuToRahu',
  oneOutside: 'kaalSarp.reason.oneOutside',
  outsideInNodeSign: 'kaalSarp.reason.outsideInNodeSign',
  spread: 'kaalSarp.reason.spread',
  partialNotCounted: 'kaalSarp.reason.partialNotCounted',
  lagnaInside: 'kaalSarp.reason.lagnaInside',
  lagnaOutside: 'kaalSarp.reason.lagnaOutside',
  onAxis: 'kaalSarp.reason.onAxis',
  timeUnknown: 'kaalSarp.reason.timeUnknown',
} as const;
export type KaalSarpReason = (typeof KAAL_SARP_REASONS)[keyof typeof KAAL_SARP_REASONS];

export interface KaalSarpOptions {
  /** Report Anshik (partial) Kaal Sarp; when off, a partial pattern is 'none'. */
  partial: boolean;
  /** The lagna must also sit in the same arc. */
  requireLagna: boolean;
  /** Which arc is Udit (Savya) and which is Anudit (Apasavya); schools differ. */
  direction: Record<KaalSarpArc, KaalSarpDirection>;
  /** A point within this many degrees of Rahu or Ketu is on the axis. 0 = exact degree only. */
  axisOrb: number;
  /** A point on the axis counts as inside both arcs, or outside both (it then breaks the pattern). */
  onAxis: 'inside' | 'outside';
}

/** Overrides for checkKaalSarp; anything left out takes the default. */
export type KaalSarpSettings = Partial<Omit<KaalSarpOptions, 'direction'>> & {
  direction?: Partial<KaalSarpOptions['direction']>;
};

export const DEFAULT_KAAL_SARP_OPTIONS: KaalSarpOptions = {
  partial: true,
  requireLagna: false,
  direction: { rahuToKetu: 'udit', ketuToRahu: 'anudit' },
  axisOrb: 0,
  onAxis: 'inside',
};

/** What the check reads. ChartResult from the API matches this shape as is. */
export interface KaalSarpInput {
  lagna: { longitude: number };
  planets: readonly { planet: Planet; longitude: number; house: number }[];
  timeUnknown?: boolean;
}

export interface KaalSarpResult {
  status: KaalSarpStatus;
  /** i18n key, e.g. kaalSarp.type.anant; null when status is 'none'. */
  type: `kaalSarp.type.${KaalSarpType}` | null;
  rahuHouse: number;
  ketuHouse: number;
  direction: KaalSarpDirection | null;
  arc: KaalSarpArc | null;
  /**
   * Measured against `arc`; when status is 'none', against the arc holding more of the seven
   * (Rahu to Ketu on a tie).
   */
  planetsInside: KaalSarpPlanet[];
  planetsOutside: KaalSarpPlanet[];
  lagnaInside: boolean;
  /** i18n keys explaining the result. */
  reasons: KaalSarpReason[];
}

/** i18n keys for status, arc and direction labels. */
export const kaalSarpStatusKey = {
  full: 'kaalSarp.status.full',
  partial: 'kaalSarp.status.partial',
  none: 'kaalSarp.status.none',
} as const satisfies Record<KaalSarpStatus, string>;

export const kaalSarpArcKey = {
  rahuToKetu: 'kaalSarp.arc.rahuToKetu',
  ketuToRahu: 'kaalSarp.arc.ketuToRahu',
} as const satisfies Record<KaalSarpArc, string>;

export const kaalSarpDirectionKey = {
  udit: 'kaalSarp.direction.udit',
  anudit: 'kaalSarp.direction.anudit',
} as const satisfies Record<KaalSarpDirection, string>;

/** Status tag colours (theme statusTones). Partial uses the dosha tone too. */
export const kaalSarpTone = {
  full: 'doshaPresent',
  partial: 'doshaPresent',
  none: 'noDosha',
} as const satisfies Record<KaalSarpStatus, StatusTone>;

const EPSILON = 1e-9;

function normalize(lon: number): number {
  const n = lon % 360;
  return n < 0 ? n + 360 : n;
}

/**
 * True if `lon` lies on the arc running forward in zodiac order from `start` to `end`, both ends
 * included. Handles the 360° → 0° wrap.
 */
export function isInArc(lon: number, start: number, end: number): boolean {
  const span = normalize(end - start);
  const offset = normalize(lon - start);
  return offset <= span + EPSILON || offset >= 360 - EPSILON;
}

/** Shortest angular distance, 0–180. */
function separation(a: number, b: number): number {
  const d = normalize(a - b);
  return d > 180 ? 360 - d : d;
}

const signOf = (lon: number) => Math.floor(normalize(lon) / 30);

const typeForHouse = (house: number) => KAAL_SARP_TYPES[house - 1] ?? KAAL_SARP_TYPES[0];

const STATUS_RANK: Record<KaalSarpStatus, number> = { full: 2, partial: 1, none: 0 };

interface ArcScan {
  arc: KaalSarpArc;
  status: KaalSarpStatus;
  inside: KaalSarpPlanet[];
  outside: KaalSarpPlanet[];
  outsideInNodeSign: boolean;
}

function readLongitude(lon: number, what: string): number {
  if (!Number.isFinite(lon)) throw new RangeError(`Kaal Sarp: ${what} longitude is not a number`);
  return normalize(lon);
}

function readHouse(house: number, what: string): number {
  if (!Number.isInteger(house) || house < 1 || house > 12) {
    throw new RangeError(`Kaal Sarp: ${what} house must be 1–12, got ${String(house)}`);
  }
  return house;
}

export function checkKaalSarp(
  kundli: KaalSarpInput,
  options: KaalSarpSettings = {},
): KaalSarpResult {
  const opts: KaalSarpOptions = {
    ...DEFAULT_KAAL_SARP_OPTIONS,
    ...options,
    direction: { ...DEFAULT_KAAL_SARP_OPTIONS.direction, ...options.direction },
  };

  const find = (planet: Planet) => kundli.planets.find((p) => p.planet === planet);

  const rahuData = find('rahu');
  if (!rahuData) throw new RangeError('Kaal Sarp: Rahu is missing from the chart');
  const rahu = readLongitude(rahuData.longitude, 'rahu');
  const rahuHouse = readHouse(rahuData.house, 'rahu');

  // Mean node: Ketu is always opposite Rahu.
  const ketuData = find('ketu');
  const ketu = ketuData ? readLongitude(ketuData.longitude, 'ketu') : normalize(rahu + 180);
  const ketuHouse = ketuData ? readHouse(ketuData.house, 'ketu') : ((rahuHouse + 5) % 12) + 1;

  const lagna = readLongitude(kundli.lagna.longitude, 'lagna');

  const longitudes = KAAL_SARP_PLANETS.map((planet) => {
    const data = find(planet);
    if (!data) throw new RangeError(`Kaal Sarp: ${planet} is missing from the chart`);
    return { planet, lon: readLongitude(data.longitude, planet) };
  });

  const onAxis = (lon: number) =>
    separation(lon, rahu) <= opts.axisOrb + EPSILON ||
    separation(lon, ketu) <= opts.axisOrb + EPSILON;

  const bounds: Record<KaalSarpArc, [number, number]> = {
    rahuToKetu: [rahu, ketu],
    ketuToRahu: [ketu, rahu],
  };

  const inArc = (lon: number, arc: KaalSarpArc) => {
    if (onAxis(lon)) return opts.onAxis === 'inside';
    const [start, end] = bounds[arc];
    return isInArc(lon, start, end);
  };

  const nodeSigns = new Set([signOf(rahu), signOf(ketu)]);

  const scan = (arc: KaalSarpArc): ArcScan => {
    const inside: KaalSarpPlanet[] = [];
    const outside: KaalSarpPlanet[] = [];
    for (const { planet, lon } of longitudes) (inArc(lon, arc) ? inside : outside).push(planet);

    // Planets in Rahu's or Ketu's sign whose degree falls on the far side of the node.
    const outsideInNodeSign =
      outside.length > 0 &&
      outside.every((planet) => {
        const lon = longitudes.find((l) => l.planet === planet)?.lon ?? 0;
        return nodeSigns.has(signOf(lon));
      });

    let status: KaalSarpStatus = 'none';
    if (outside.length === 0) status = 'full';
    else if (outside.length === 1 || outsideInNodeSign) status = 'partial';
    return { arc, status, inside, outside, outsideInNodeSign };
  };

  const scans = [scan('rahuToKetu'), scan('ketuToRahu')];
  const best = scans.reduce((a, b) => {
    const rank = STATUS_RANK[b.status] - STATUS_RANK[a.status];
    if (rank !== 0) return rank > 0 ? b : a;
    return b.outside.length < a.outside.length ? b : a;
  });

  const lagnaInside = inArc(lagna, best.arc);
  const reasons: KaalSarpReason[] = [];
  let status = best.status;

  if (status === 'full') {
    reasons.push(
      best.arc === 'rahuToKetu'
        ? KAAL_SARP_REASONS.allInRahuToKetu
        : KAAL_SARP_REASONS.allInKetuToRahu,
    );
  } else if (status === 'partial') {
    if (best.outside.length === 1) reasons.push(KAAL_SARP_REASONS.oneOutside);
    if (best.outsideInNodeSign) reasons.push(KAAL_SARP_REASONS.outsideInNodeSign);
    if (!opts.partial) {
      status = 'none';
      reasons.push(KAAL_SARP_REASONS.partialNotCounted);
    }
  } else {
    reasons.push(KAAL_SARP_REASONS.spread);
  }

  if (opts.requireLagna && status !== 'none') {
    if (lagnaInside) {
      reasons.push(KAAL_SARP_REASONS.lagnaInside);
    } else {
      status = 'none';
      reasons.push(KAAL_SARP_REASONS.lagnaOutside);
    }
  }

  if (longitudes.some(({ lon }) => onAxis(lon))) reasons.push(KAAL_SARP_REASONS.onAxis);
  if (kundli.timeUnknown) reasons.push(KAAL_SARP_REASONS.timeUnknown);

  const present = status !== 'none';
  return {
    status,
    type: present ? (`kaalSarp.type.${typeForHouse(rahuHouse)}` as const) : null,
    rahuHouse,
    ketuHouse,
    direction: present ? opts.direction[best.arc] : null,
    arc: present ? best.arc : null,
    planetsInside: best.inside,
    planetsOutside: best.outside,
    lagnaInside,
    reasons,
  };
}
