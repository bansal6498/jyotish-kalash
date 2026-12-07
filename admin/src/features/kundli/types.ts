export const ZODIAC_SIGNS = [
  'aries',
  'taurus',
  'gemini',
  'cancer',
  'leo',
  'virgo',
  'libra',
  'scorpio',
  'sagittarius',
  'capricorn',
  'aquarius',
  'pisces',
] as const;
export type ZodiacSign = (typeof ZODIAC_SIGNS)[number];

export const PLANETS = [
  'sun',
  'moon',
  'mars',
  'mercury',
  'jupiter',
  'venus',
  'saturn',
  'rahu',
  'ketu',
] as const;
export type Planet = (typeof PLANETS)[number];

export type Nakshatra =
  | 'ashwini'
  | 'bharani'
  | 'krittika'
  | 'rohini'
  | 'mrigashira'
  | 'ardra'
  | 'punarvasu'
  | 'pushya'
  | 'ashlesha'
  | 'magha'
  | 'purvaPhalguni'
  | 'uttaraPhalguni'
  | 'hasta'
  | 'chitra'
  | 'swati'
  | 'vishakha'
  | 'anuradha'
  | 'jyeshtha'
  | 'mula'
  | 'purvaAshadha'
  | 'uttaraAshadha'
  | 'shravana'
  | 'dhanishta'
  | 'shatabhisha'
  | 'purvaBhadrapada'
  | 'uttaraBhadrapada'
  | 'revati';

export type Varga = 'd1' | 'd2' | 'd3' | 'd7' | 'd9' | 'd10' | 'd12';
export type Dignity =
  'exalted' | 'moolatrikona' | 'own' | 'friend' | 'neutral' | 'enemy' | 'debilitated';

export interface PlanetPosition {
  planet: Planet;
  sign: ZodiacSign;
  degreeInSign: number;
  longitude: number;
  house: number;
  nakshatra: Nakshatra;
  pada: number;
  nakshatraLord: Planet;
  isRetrograde: boolean;
  isCombust: boolean;
  dignity: Dignity;
}

export interface VargaChart {
  varga: Varga;
  lagna: ZodiacSign;
  planets: { planet: Planet; sign: ZodiacSign }[];
}

export interface DashaPeriod {
  lord: Planet;
  level: number;
  start: string;
  end: string;
  subPeriods: DashaPeriod[];
}

export interface ManglikInfo {
  /** Mars in house 1, 2, 4, 7, 8 or 12 from the lagna. */
  isManglik: boolean;
  /** Same houses from the Moon only (partial Mangal). */
  isAnshikMangal?: boolean;
  fromLagna: boolean;
  fromMoon: boolean;
  marsHouseFromLagna: number;
  marsHouseFromMoon: number;
  providerScore: number | null;
}

export interface ChartResult {
  lagna: {
    sign: ZodiacSign;
    degreeInSign: number;
    longitude: number;
    nakshatra: Nakshatra;
    pada: number;
  };
  moonSign: ZodiacSign;
  moonNakshatra: Nakshatra;
  moonPada: number;
  timeUnknown: boolean;
  planets: PlanetPosition[];
  houses: { number: number; sign: ZodiacSign; lord: Planet; planets: Planet[] }[];
  vargas: VargaChart[];
  dasha: DashaPeriod[];
  manglik: ManglikInfo;
}

export interface AstrologySettings {
  ayanamsa: string;
  nodeType: string;
  dasaSystem: string;
  dasaYearConvention: string;
  matchingTables: string;
}

export interface KundliResponse {
  birthProfileId: string | null;
  name: string;
  chart: ChartResult;
  provider: string;
  settings: AstrologySettings;
  calculatedAt: string;
  isStale: boolean;
}

/** 12 houses (1-based) placed from the lagna sign; each lists its sign and the planets in it. */
export function housesFrom(lagna: ZodiacSign, placements: { planet: Planet; sign: ZodiacSign }[]) {
  const first = ZODIAC_SIGNS.indexOf(lagna);
  return Array.from({ length: 12 }, (_, i) => {
    const sign = ZODIAC_SIGNS[(first + i) % 12] ?? 'aries';
    return {
      house: i + 1,
      sign,
      signNumber: ((first + i) % 12) + 1,
      planets: placements.filter((p) => p.sign === sign).map((p) => p.planet),
    };
  });
}

/** The dasha period running at `at` (and its running children). */
export function currentChain(periods: DashaPeriod[], at: Date = new Date()): DashaPeriod[] {
  const time = at.getTime();
  const running = periods.find((p) => Date.parse(p.start) <= time && time < Date.parse(p.end));
  return running ? [running, ...currentChain(running.subPeriods, at)] : [];
}
