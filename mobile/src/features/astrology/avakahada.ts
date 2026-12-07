import {
  NAKSHATRAS,
  ZODIAC_SIGNS,
  type ChartResult,
  type Nakshatra,
  type Planet,
  type ZodiacSign,
} from '@/features/astrology/types';

// Avakahada Chakra: the classical birth attributes read from the Moon's sign and nakshatra.
// Varna, Vashya, Yoni, Gana and Nadi use the same tables as the API's Guna Milan
// (backend/src/JyotishKalash.Application/Astrology/GunaMilan.cs), so a Kundli and a match agree.

export type Varna = 'brahmin' | 'kshatriya' | 'vaishya' | 'shudra';
export type Vashya = 'chatushpada' | 'manava' | 'jalachara' | 'vanachara' | 'keeta';
export type Yoni =
  | 'horse'
  | 'elephant'
  | 'sheep'
  | 'serpent'
  | 'dog'
  | 'cat'
  | 'rat'
  | 'cow'
  | 'buffalo'
  | 'tiger'
  | 'deer'
  | 'monkey'
  | 'mongoose'
  | 'lion';
export type Gana = 'deva' | 'manushya' | 'rakshasa';
export type Nadi = 'adi' | 'madhya' | 'antya';
export type Tatva = 'fire' | 'earth' | 'air' | 'water';
export type Yunja = 'adya' | 'madhya' | 'antya';
export type Paya = 'swarna' | 'rajat' | 'tamra' | 'loha';

const VARNA_NAMES: readonly Varna[] = ['shudra', 'vaishya', 'kshatriya', 'brahmin'];
/** Water signs Brahmin, fire Kshatriya, earth Vaishya, air Shudra. */
const SIGN_VARNA = [2, 1, 0, 3, 2, 1, 0, 3, 2, 1, 0, 3] as const;

const YONI_NAMES: readonly Yoni[] = [
  'horse',
  'elephant',
  'sheep',
  'serpent',
  'dog',
  'cat',
  'rat',
  'cow',
  'buffalo',
  'tiger',
  'deer',
  'monkey',
  'mongoose',
  'lion',
];
const NAKSHATRA_YONI = [
  0, 1, 2, 3, 3, 4, 5, 2, 5, 6, 6, 7, 8, 9, 8, 9, 10, 10, 4, 11, 12, 11, 13, 0, 13, 7, 1,
] as const;

const GANA_NAMES: readonly Gana[] = ['deva', 'manushya', 'rakshasa'];
const NAKSHATRA_GANA = [
  0, 1, 2, 1, 0, 1, 0, 0, 2, 2, 1, 1, 0, 2, 0, 2, 0, 2, 2, 1, 1, 0, 2, 2, 1, 1, 0,
] as const;

const NADI_NAMES: readonly Nadi[] = ['adi', 'madhya', 'antya'];
const NADI_CYCLE = [0, 1, 2, 2, 1, 0] as const;

const TATVA_CYCLE: readonly Tatva[] = ['fire', 'earth', 'air', 'water'];

/** Lords of the signs, Aries to Pisces. */
const SIGN_LORDS: readonly Planet[] = [
  'mars',
  'venus',
  'mercury',
  'moon',
  'sun',
  'mercury',
  'venus',
  'mars',
  'jupiter',
  'saturn',
  'saturn',
  'jupiter',
];

/** Vimshottari order: nakshatra n is ruled by NAKSHATRA_LORDS[n % 9]. */
const NAKSHATRA_LORDS: readonly Planet[] = [
  'ketu',
  'venus',
  'sun',
  'moon',
  'mars',
  'rahu',
  'jupiter',
  'saturn',
  'mercury',
];

/** Name syllables (namakshar), one per pada of each nakshatra, Ashwini pada 1 first. */
export interface Syllable {
  en: string;
  hi: string;
}
const SYLLABLES: readonly (readonly [Syllable, Syllable, Syllable, Syllable])[] = [
  [
    { en: 'Chu', hi: 'चू' },
    { en: 'Che', hi: 'चे' },
    { en: 'Cho', hi: 'चो' },
    { en: 'La', hi: 'ला' },
  ],
  [
    { en: 'Li', hi: 'ली' },
    { en: 'Lu', hi: 'लू' },
    { en: 'Le', hi: 'ले' },
    { en: 'Lo', hi: 'लो' },
  ],
  [
    { en: 'A', hi: 'अ' },
    { en: 'I', hi: 'इ' },
    { en: 'U', hi: 'उ' },
    { en: 'E', hi: 'ए' },
  ],
  [
    { en: 'O', hi: 'ओ' },
    { en: 'Va', hi: 'वा' },
    { en: 'Vi', hi: 'वी' },
    { en: 'Vu', hi: 'वू' },
  ],
  [
    { en: 'Ve', hi: 'वे' },
    { en: 'Vo', hi: 'वो' },
    { en: 'Ka', hi: 'का' },
    { en: 'Ki', hi: 'की' },
  ],
  [
    { en: 'Ku', hi: 'कू' },
    { en: 'Gha', hi: 'घ' },
    { en: 'Na', hi: 'ङ' },
    { en: 'Chha', hi: 'छ' },
  ],
  [
    { en: 'Ke', hi: 'के' },
    { en: 'Ko', hi: 'को' },
    { en: 'Ha', hi: 'हा' },
    { en: 'Hi', hi: 'ही' },
  ],
  [
    { en: 'Hu', hi: 'हू' },
    { en: 'He', hi: 'हे' },
    { en: 'Ho', hi: 'हो' },
    { en: 'Da', hi: 'डा' },
  ],
  [
    { en: 'Di', hi: 'डी' },
    { en: 'Du', hi: 'डू' },
    { en: 'De', hi: 'डे' },
    { en: 'Do', hi: 'डो' },
  ],
  [
    { en: 'Ma', hi: 'मा' },
    { en: 'Mi', hi: 'मी' },
    { en: 'Mu', hi: 'मू' },
    { en: 'Me', hi: 'मे' },
  ],
  [
    { en: 'Mo', hi: 'मो' },
    { en: 'Ta', hi: 'टा' },
    { en: 'Ti', hi: 'टी' },
    { en: 'Tu', hi: 'टू' },
  ],
  [
    { en: 'Te', hi: 'टे' },
    { en: 'To', hi: 'टो' },
    { en: 'Pa', hi: 'पा' },
    { en: 'Pi', hi: 'पी' },
  ],
  [
    { en: 'Pu', hi: 'पू' },
    { en: 'Sha', hi: 'ष' },
    { en: 'Na', hi: 'ण' },
    { en: 'Tha', hi: 'ठ' },
  ],
  [
    { en: 'Pe', hi: 'पे' },
    { en: 'Po', hi: 'पो' },
    { en: 'Ra', hi: 'रा' },
    { en: 'Ri', hi: 'री' },
  ],
  [
    { en: 'Ru', hi: 'रू' },
    { en: 'Re', hi: 'रे' },
    { en: 'Ro', hi: 'रो' },
    { en: 'Ta', hi: 'ता' },
  ],
  [
    { en: 'Ti', hi: 'ती' },
    { en: 'Tu', hi: 'तू' },
    { en: 'Te', hi: 'ते' },
    { en: 'To', hi: 'तो' },
  ],
  [
    { en: 'Na', hi: 'ना' },
    { en: 'Ni', hi: 'नी' },
    { en: 'Nu', hi: 'नू' },
    { en: 'Ne', hi: 'ने' },
  ],
  [
    { en: 'No', hi: 'नो' },
    { en: 'Ya', hi: 'या' },
    { en: 'Yi', hi: 'यी' },
    { en: 'Yu', hi: 'यू' },
  ],
  [
    { en: 'Ye', hi: 'ये' },
    { en: 'Yo', hi: 'यो' },
    { en: 'Bha', hi: 'भा' },
    { en: 'Bhi', hi: 'भी' },
  ],
  [
    { en: 'Bhu', hi: 'भू' },
    { en: 'Dha', hi: 'धा' },
    { en: 'Pha', hi: 'फा' },
    { en: 'Dha', hi: 'ढा' },
  ],
  [
    { en: 'Bhe', hi: 'भे' },
    { en: 'Bho', hi: 'भो' },
    { en: 'Ja', hi: 'जा' },
    { en: 'Ji', hi: 'जी' },
  ],
  [
    { en: 'Khi', hi: 'खी' },
    { en: 'Khu', hi: 'खू' },
    { en: 'Khe', hi: 'खे' },
    { en: 'Kho', hi: 'खो' },
  ],
  [
    { en: 'Ga', hi: 'गा' },
    { en: 'Gi', hi: 'गी' },
    { en: 'Gu', hi: 'गू' },
    { en: 'Ge', hi: 'गे' },
  ],
  [
    { en: 'Go', hi: 'गो' },
    { en: 'Sa', hi: 'सा' },
    { en: 'Si', hi: 'सी' },
    { en: 'Su', hi: 'सू' },
  ],
  [
    { en: 'Se', hi: 'से' },
    { en: 'So', hi: 'सो' },
    { en: 'Da', hi: 'दा' },
    { en: 'Di', hi: 'दी' },
  ],
  [
    { en: 'Du', hi: 'दू' },
    { en: 'Tha', hi: 'थ' },
    { en: 'Jha', hi: 'झ' },
    { en: 'Na', hi: 'ञ' },
  ],
  [
    { en: 'De', hi: 'दे' },
    { en: 'Do', hi: 'दो' },
    { en: 'Cha', hi: 'चा' },
    { en: 'Chi', hi: 'ची' },
  ],
];

export const signLord = (sign: ZodiacSign): Planet =>
  SIGN_LORDS[ZODIAC_SIGNS.indexOf(sign)] ?? 'sun';

export const nakshatraLord = (nakshatra: Nakshatra): Planet =>
  NAKSHATRA_LORDS[NAKSHATRAS.indexOf(nakshatra) % 9] ?? 'ketu';

function vashyaOf(sign: ZodiacSign, degreeInSign: number): Vashya {
  switch (sign) {
    case 'aries':
    case 'taurus':
      return 'chatushpada';
    case 'gemini':
    case 'virgo':
    case 'libra':
    case 'aquarius':
      return 'manava';
    case 'cancer':
    case 'pisces':
      return 'jalachara';
    case 'leo':
      return 'vanachara';
    case 'scorpio':
      return 'keeta';
    // First half of Sagittarius is human, second half four-footed; Capricorn the other way, then aquatic.
    case 'sagittarius':
      return degreeInSign < 15 ? 'manava' : 'chatushpada';
    case 'capricorn':
      return degreeInSign < 15 ? 'chatushpada' : 'jalachara';
  }
}

/** Yunja: Revati to Mrigashira adya, Ardra to Jyeshtha madhya, Mula to Uttara Bhadrapada antya. */
function yunjaOf(index: number): Yunja {
  if (index === 26 || index <= 4) return 'adya';
  return index <= 17 ? 'madhya' : 'antya';
}

/** Paya from the Moon's house counted from the lagna. */
function payaOf(moonHouse: number): Paya {
  if ([1, 6, 11].includes(moonHouse)) return 'swarna';
  if ([2, 5, 9].includes(moonHouse)) return 'rajat';
  if ([3, 7, 10].includes(moonHouse)) return 'tamra';
  return 'loha';
}

export interface Avakahada {
  varna: Varna;
  vashya: Vashya;
  yoni: Yoni;
  gana: Gana;
  nadi: Nadi;
  signLord: Planet;
  nakshatraLord: Planet;
  lagnaLord: Planet;
  tatva: Tatva;
  yunja: Yunja;
  /** Needs the lagna, so null when the birth time is not known. */
  paya: Paya | null;
  /** First syllable for a name, in English and Hindi. */
  syllable: Syllable;
}

export function avakahada(chart: ChartResult): Avakahada {
  const signIndex = ZODIAC_SIGNS.indexOf(chart.moonSign);
  const nak = NAKSHATRAS.indexOf(chart.moonNakshatra);
  const moon = chart.planets.find((p) => p.planet === 'moon');
  const pada = Math.min(Math.max(chart.moonPada, 1), 4) - 1;
  return {
    varna: VARNA_NAMES[SIGN_VARNA[signIndex] ?? 0] ?? 'shudra',
    vashya: vashyaOf(chart.moonSign, moon?.degreeInSign ?? 0),
    yoni: YONI_NAMES[NAKSHATRA_YONI[nak] ?? 0] ?? 'horse',
    gana: GANA_NAMES[NAKSHATRA_GANA[nak] ?? 0] ?? 'deva',
    nadi: NADI_NAMES[NADI_CYCLE[nak % 6] ?? 0] ?? 'adi',
    signLord: signLord(chart.moonSign),
    nakshatraLord: nakshatraLord(chart.moonNakshatra),
    lagnaLord: signLord(chart.lagna.sign),
    tatva: TATVA_CYCLE[signIndex % 4] ?? 'fire',
    yunja: yunjaOf(nak),
    paya: chart.timeUnknown || !moon ? null : payaOf(moon.house),
    syllable: SYLLABLES[nak]?.[pada] ?? { en: 'A', hi: 'अ' },
  };
}
