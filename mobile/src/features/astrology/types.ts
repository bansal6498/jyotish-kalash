import { z } from 'zod';
import { GENDERS } from '@/features/me/gender';

// Shapes of the API's astrology DTOs (camelCase JSON, enums as camelCase strings).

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

export const NAKSHATRAS = [
  'ashwini',
  'bharani',
  'krittika',
  'rohini',
  'mrigashira',
  'ardra',
  'punarvasu',
  'pushya',
  'ashlesha',
  'magha',
  'purvaPhalguni',
  'uttaraPhalguni',
  'hasta',
  'chitra',
  'swati',
  'vishakha',
  'anuradha',
  'jyeshtha',
  'mula',
  'purvaAshadha',
  'uttaraAshadha',
  'shravana',
  'dhanishta',
  'shatabhisha',
  'purvaBhadrapada',
  'uttaraBhadrapada',
  'revati',
] as const;
export type Nakshatra = (typeof NAKSHATRAS)[number];

export const VARGAS = ['d1', 'd2', 'd3', 'd7', 'd9', 'd10', 'd12'] as const;
export type Varga = (typeof VARGAS)[number];

export const DIGNITIES = [
  'exalted',
  'moolatrikona',
  'own',
  'friend',
  'neutral',
  'enemy',
  'debilitated',
] as const;

export const YOGAS = [
  'vishkambha',
  'priti',
  'ayushman',
  'saubhagya',
  'shobhana',
  'atiganda',
  'sukarma',
  'dhriti',
  'shula',
  'ganda',
  'vriddhi',
  'dhruva',
  'vyaghata',
  'harshana',
  'vajra',
  'siddhi',
  'vyatipata',
  'variyan',
  'parigha',
  'shiva',
  'siddha',
  'sadhya',
  'shubha',
  'shukla',
  'brahma',
  'indra',
  'vaidhriti',
] as const;

export const KARANAS = [
  'bava',
  'balava',
  'kaulava',
  'taitila',
  'gara',
  'vanija',
  'vishti',
  'shakuni',
  'chatushpada',
  'naga',
  'kimstughna',
] as const;

export const LUNAR_MONTHS = [
  'chaitra',
  'vaishakha',
  'jyeshtha',
  'ashadha',
  'shravana',
  'bhadrapada',
  'ashwin',
  'kartika',
  'margashirsha',
  'pausha',
  'magha',
  'phalguna',
] as const;

export const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

export const KOOTAS = [
  'varna',
  'vashya',
  'tara',
  'yoni',
  'grahaMaitri',
  'gana',
  'bhakoot',
  'nadi',
] as const;
export type Koota = (typeof KOOTAS)[number];

export const VERDICTS = ['notRecommended', 'average', 'good', 'excellent'] as const;
export type Verdict = (typeof VERDICTS)[number];

export const CANCELLATION_RULES = [
  'nadiSameSignDifferentNakshatra',
  'nadiSameNakshatraDifferentSign',
  'nadiSameNakshatraDifferentPada',
  'bhakootSameLord',
  'bhakootFriendlyLords',
] as const;

const sign = z.enum(ZODIAC_SIGNS);
const planet = z.enum(PLANETS);
const nakshatra = z.enum(NAKSHATRAS);

const dashaPeriodSchema: z.ZodType<DashaPeriod> = z.lazy(() =>
  z.object({
    lord: planet,
    level: z.number(),
    start: z.string(),
    end: z.string(),
    subPeriods: z.array(dashaPeriodSchema),
  }),
);
export interface DashaPeriod {
  lord: Planet;
  level: number;
  /** ISO date-time with offset */
  start: string;
  end: string;
  subPeriods: DashaPeriod[];
}

export const manglikSchema = z.object({
  /** Mars in house 1, 2, 4, 7, 8 or 12 from the lagna. */
  isManglik: z.boolean(),
  /** Same houses from the Moon only: partial (Anshik) Mangal. Older API builds don't send it. */
  isAnshikMangal: z.boolean().default(false),
  fromLagna: z.boolean(),
  fromMoon: z.boolean(),
  marsHouseFromLagna: z.number(),
  marsHouseFromMoon: z.number(),
  providerScore: z.number().nullable(),
});
export type ManglikInfo = z.infer<typeof manglikSchema>;

export type ManglikStatus = 'manglik' | 'anshik' | 'none';

export function manglikStatus(m: Pick<ManglikInfo, 'isManglik' | 'isAnshikMangal'>): ManglikStatus {
  if (m.isManglik) return 'manglik';
  return m.isAnshikMangal ? 'anshik' : 'none';
}

/** i18n key for a Manglik status label. */
export const manglikStatusKey = {
  manglik: 'kundli.manglikYes',
  anshik: 'kundli.manglikAnshik',
  none: 'kundli.manglikNo',
} as const satisfies Record<ManglikStatus, string>;

export const chartSchema = z.object({
  lagna: z.object({
    sign,
    degreeInSign: z.number(),
    longitude: z.number(),
    nakshatra,
    pada: z.number(),
  }),
  moonSign: sign,
  moonNakshatra: nakshatra,
  moonPada: z.number(),
  timeUnknown: z.boolean(),
  planets: z.array(
    z.object({
      planet,
      sign,
      degreeInSign: z.number(),
      longitude: z.number(),
      house: z.number(),
      nakshatra,
      pada: z.number(),
      nakshatraLord: planet,
      isRetrograde: z.boolean(),
      isCombust: z.boolean(),
      dignity: z.enum(DIGNITIES),
    }),
  ),
  vargas: z.array(
    z.object({
      varga: z.enum(VARGAS),
      lagna: sign,
      planets: z.array(z.object({ planet, sign })),
    }),
  ),
  dasha: z.array(dashaPeriodSchema),
  manglik: manglikSchema,
});
export type ChartResult = z.infer<typeof chartSchema>;
export type PlanetPosition = ChartResult['planets'][number];

export const kundliResponseSchema = z.object({
  birthProfileId: z.string().nullable(),
  name: z.string(),
  chart: chartSchema,
  calculatedAt: z.string(),
  isStale: z.boolean(),
});
export type KundliResponse = z.infer<typeof kundliResponseSchema>;

// ---------- Matching ----------

const matchPersonSchema = z.object({
  name: z.string(),
  moonSign: sign,
  nakshatra,
  pada: z.number(),
  manglik: manglikSchema,
});

export const matchResultSchema = z.object({
  boy: matchPersonSchema,
  girl: matchPersonSchema,
  kootas: z.array(
    z.object({
      koota: z.enum(KOOTAS),
      obtained: z.number(),
      max: z.number(),
      boyValue: z.string(),
      girlValue: z.string(),
    }),
  ),
  total: z.number(),
  max: z.number(),
  nadiDosha: z.boolean(),
  bhakootDosha: z.boolean(),
  manglikMismatch: z.boolean(),
  verdict: z.enum(VERDICTS),
  cancellations: z.array(z.object({ dosha: z.enum(KOOTAS), rule: z.enum(CANCELLATION_RULES) })),
  nadiDoshaActive: z.boolean(),
  bhakootDoshaActive: z.boolean(),
});
export type MatchResult = z.infer<typeof matchResultSchema>;
export type KootaScore = MatchResult['kootas'][number];

/** Birth details a match was calculated from (the API's BirthInput); null time = not known. */
export const birthInputSchema = z.object({
  name: z.string(),
  gender: z.enum(GENDERS),
  birthDate: z.string(),
  birthTime: z.string().nullable(), // HH:mm:ss, local
  placeName: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  timeZoneId: z.string(),
});
export type BirthInput = z.infer<typeof birthInputSchema>;

export const matchReportSchema = z.object({
  id: z.string(),
  boy: birthInputSchema,
  girl: birthInputSchema,
  result: matchResultSchema,
  createdAt: z.string(),
});
export type MatchReport = z.infer<typeof matchReportSchema>;

export const matchListItemSchema = z.object({
  id: z.string(),
  boyName: z.string(),
  girlName: z.string(),
  total: z.number(),
  verdict: z.enum(VERDICTS),
  createdAt: z.string(),
});
export type MatchListItem = z.infer<typeof matchListItemSchema>;

/** Birth details of someone not saved (POST /matching, `details`). */
export interface BirthDetailsRequest {
  name: string;
  gender: (typeof GENDERS)[number];
  birthDate: string;
  birthTime: string | null;
  timeUnknown: boolean;
  placeName: string;
  latitude: number;
  longitude: number;
  timeZoneId: string;
}

export type MatchParty = { birthProfileId: string } | { details: BirthDetailsRequest };
export interface MatchRequest {
  boy: MatchParty;
  girl: MatchParty;
}

// ---------- Panchang ----------

const timeWindowSchema = z.object({ start: z.string(), end: z.string() });
export type TimeWindow = z.infer<typeof timeWindowSchema>;

export const CHOGHADIYAS = ['udveg', 'char', 'labh', 'amrit', 'kaal', 'shubh', 'rog'] as const;
export type ChoghadiyaName = (typeof CHOGHADIYAS)[number];
export type ChoghadiyaQuality = 'good' | 'neutral' | 'bad';

const choghadiyaSchema = z.object({
  name: z.enum(CHOGHADIYAS),
  start: z.string(),
  end: z.string(),
  isNight: z.boolean(),
});
export type ChoghadiyaPeriod = z.infer<typeof choghadiyaSchema>;

export const panchangSchema = z.object({
  date: z.string(),
  timeZoneId: z.string(),
  sunrise: z.string(),
  sunset: z.string(),
  vara: z.enum(WEEKDAYS),
  tithi: z.object({
    number: z.number(),
    paksha: z.enum(['shukla', 'krishna']),
    endsAt: z.string().nullable(),
  }),
  paksha: z.enum(['shukla', 'krishna']),
  nakshatra: z.object({ nakshatra, pada: z.number(), endsAt: z.string().nullable() }),
  yoga: z.enum(YOGAS),
  karana: z.enum(KARANAS),
  lunarMonth: z.enum(LUNAR_MONTHS),
  isAdhikaMonth: z.boolean(),
  rahuKaal: timeWindowSchema,
  yamaganda: timeWindowSchema,
  gulika: timeWindowSchema,
  abhijit: timeWindowSchema.nullable(),
  // Absent from Panchangs cached by an older API; the app then hides the Choghadiya.
  nextSunrise: z.string().optional(),
  choghadiya: z.array(choghadiyaSchema).default([]),
});
export type Panchang = z.infer<typeof panchangSchema>;

/** Amrit, Shubh and Labh are auspicious; Char is neutral; Udveg, Kaal and Rog are inauspicious. */
export function choghadiyaQuality(name: ChoghadiyaName): ChoghadiyaQuality {
  if (name === 'amrit' || name === 'shubh' || name === 'labh') return 'good';
  return name === 'char' ? 'neutral' : 'bad';
}

/**
 * The Choghadiya running at `at` and the one after it. A Vedic day runs sunrise to sunrise, so before
 * today's sunrise the running one is in yesterday's night: pass yesterday's list as `previous`.
 */
export function currentChoghadiya(
  periods: ChoghadiyaPeriod[],
  at: number,
  previous: ChoghadiyaPeriod[] = [],
): { current: ChoghadiyaPeriod; next: ChoghadiyaPeriod | null } | null {
  const all = [...previous, ...periods];
  const i = all.findIndex((p) => Date.parse(p.start) <= at && at < Date.parse(p.end));
  const current = all[i];
  return current ? { current, next: all[i + 1] ?? null } : null;
}

export const panchangResponseSchema = z.object({ panchang: panchangSchema });

// ---------- Horoscope ----------

export const HOROSCOPE_PERIODS = ['daily', 'monthly', 'yearly'] as const;
export type HoroscopePeriod = (typeof HOROSCOPE_PERIODS)[number];

/** First day of the period containing "YYYY-MM-DD": the day, the 1st of the month, or 1 January. */
export function horoscopePeriodStart(period: HoroscopePeriod, date: string): string {
  if (period === 'monthly') return `${date.slice(0, 7)}-01`;
  if (period === 'yearly') return `${date.slice(0, 4)}-01-01`;
  return date;
}

/** A date the period's text calls out ("YYYY-MM-DD" and a short note). */
export const horoscopeKeyDateSchema = z.object({ date: z.string(), note: z.string() });
export type HoroscopeKeyDate = z.infer<typeof horoscopeKeyDateSchema>;

/**
 * A horoscope split into sections, in one language. Daily: all but `keyDates` and `quarterHighlights`.
 * Monthly: daily sections plus key dates. Yearly: no lucky values or rating; four quarter highlights.
 */
export const horoscopeContentSchema = z.object({
  overview: z.string(),
  love: z.string(),
  career: z.string(),
  money: z.string(),
  health: z.string(),
  luckyNumber: z.number().int().nullish(),
  luckyColour: z.string().nullish(),
  /** 1–5 */
  rating: z.number().int().min(1).max(5).nullish(),
  remedy: z.string(),
  keyDates: z.array(horoscopeKeyDateSchema).nullish(),
  quarterHighlights: z.array(z.string()).nullish(),
});
export type HoroscopeContent = z.infer<typeof horoscopeContentSchema>;

/** Section keys in display order; titles live under `horoscope.section.*`. */
export const HOROSCOPE_TEXT_SECTIONS = [
  'overview',
  'love',
  'career',
  'money',
  'health',
  'remedy',
] as const;
export type HoroscopeTextSection = (typeof HOROSCOPE_TEXT_SECTIONS)[number];

/**
 * One sign's daily, monthly or yearly horoscope (`date` is the first day of the period). `textEn`/`textHi` always
 * hold the full text; `contentEn`/`contentHi` hold the same text in sections when the horoscope has them.
 */
export const dailyHoroscopeSchema = z.object({
  date: z.string(),
  sign,
  available: z.boolean(),
  textEn: z.string().nullable(),
  textHi: z.string().nullable(),
  contentEn: horoscopeContentSchema.nullish(),
  contentHi: horoscopeContentSchema.nullish(),
});
export type DailyHoroscope = z.infer<typeof dailyHoroscopeSchema>;

/** The text and sections in the app language, falling back to the other language when one is empty. */
export function horoscopeFor(horoscope: DailyHoroscope, language: 'en' | 'hi') {
  const hi = language === 'hi';
  const text =
    (hi ? horoscope.textHi : horoscope.textEn) ||
    (hi ? horoscope.textEn : horoscope.textHi) ||
    null;
  const content =
    (hi ? horoscope.contentHi : horoscope.contentEn) ??
    (hi ? horoscope.contentEn : horoscope.contentHi) ??
    null;
  return { text, content };
}

// ---------- Chart helpers ----------

/** 12 houses (1-based) placed from the lagna sign; each lists its sign and the planets in it. */
export function housesFrom(lagna: ZodiacSign, placements: { planet: Planet; sign: ZodiacSign }[]) {
  const first = ZODIAC_SIGNS.indexOf(lagna);
  return Array.from({ length: 12 }, (_, i) => {
    const houseSign = ZODIAC_SIGNS[(first + i) % 12] ?? 'aries';
    return {
      house: i + 1,
      sign: houseSign,
      signNumber: ((first + i) % 12) + 1,
      planets: placements.filter((p) => p.sign === houseSign).map((p) => p.planet),
    };
  });
}

/** The dasha period running at `at`, followed by its running sub-periods. */
export function currentChain(periods: DashaPeriod[], at: Date = new Date()): DashaPeriod[] {
  const time = at.getTime();
  const running = periods.find((p) => Date.parse(p.start) <= time && time < Date.parse(p.end));
  return running ? [running, ...currentChain(running.subPeriods, at)] : [];
}

/** Degrees within a sign as 12°34′. */
export function formatDegrees(degrees: number): string {
  let whole = Math.floor(degrees);
  let minutes = Math.round((degrees - whole) * 60);
  if (minutes === 60) {
    whole += 1;
    minutes = 0;
  }
  return `${String(whole)}°${String(minutes).padStart(2, '0')}′`;
}

/**
 * Wall-clock "HH:mm" of an ISO date-time as written by the API (which already carries the place's
 * offset), so Panchang times show in the place's zone whatever the phone's zone is.
 */
export function wallTime(iso: string): string {
  return iso.slice(11, 16);
}

/** "YYYY-MM-DD" part of an ISO date-time as written by the API. */
export function wallDate(iso: string): string {
  return iso.slice(0, 10);
}

/** A planet's sign changes and stations, from GET /transits/{planet}. Times are UTC ISO strings. */
export const transitTableSchema = z.object({
  planet,
  from: z.string(),
  to: z.string(),
  startSign: sign,
  startRetrograde: z.boolean(),
  /** Each entry into a new sign; retrograde = it came in moving backwards. */
  ingresses: z.array(z.object({ time: z.string(), sign, retrograde: z.boolean() })),
  /** Each moment the planet turns retrograde (true) or direct (false). */
  stations: z.array(z.object({ time: z.string(), retrograde: z.boolean() })),
});
export type TransitTable = z.infer<typeof transitTableSchema>;

export const transitTableResponseSchema = z.object({
  table: transitTableSchema,
  provider: z.string(),
  ayanamsa: z.string(),
  calculatedAt: z.string(),
});
export type TransitTableResponse = z.infer<typeof transitTableResponseSchema>;
