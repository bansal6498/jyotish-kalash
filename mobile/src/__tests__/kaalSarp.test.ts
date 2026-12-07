import {
  KAAL_SARP_PLANETS,
  KAAL_SARP_REASONS,
  KAAL_SARP_TYPES,
  checkKaalSarp,
  isInArc,
  kaalSarpTone,
  type KaalSarpInput,
  type KaalSarpPlanet,
  type KaalSarpResult,
} from '@/features/astrology/kaalSarp';
import {
  ZODIAC_SIGNS,
  type ChartResult,
  type Planet,
  type ZodiacSign,
} from '@/features/astrology/types';
import en from '@/i18n/locales/en.json';
import hi from '@/i18n/locales/hi.json';
import { statusTones } from '@/theme/colors';

type Longitudes = Record<KaalSarpPlanet, number>;

const signIndex = (lon: number) => Math.floor((((lon % 360) + 360) % 360) / 30);
const houseFrom = (lagna: number, lon: number) =>
  ((signIndex(lon) - signIndex(lagna) + 12) % 12) + 1;

/** Chart with whole-sign houses from the lagna, like the API's. Ketu opposite Rahu unless given. */
function chart(
  rahu: number,
  planets: Longitudes,
  lagna = 0,
  extra: { ketu?: number | null; timeUnknown?: boolean } = {},
): KaalSarpInput {
  const ketu = extra.ketu === undefined ? (rahu + 180) % 360 : extra.ketu;
  const nodes: { planet: Planet; longitude: number }[] = [{ planet: 'rahu', longitude: rahu }];
  if (ketu !== null) nodes.push({ planet: 'ketu', longitude: ketu });
  return {
    lagna: { longitude: lagna },
    timeUnknown: extra.timeUnknown,
    planets: [
      ...KAAL_SARP_PLANETS.map((planet) => ({ planet, longitude: planets[planet] })),
      ...nodes,
    ].map((p) => ({ ...p, house: houseFrom(lagna, p.longitude) })),
  };
}

/** Seven longitudes in planet order. */
const at = (...lons: number[]): Longitudes =>
  Object.fromEntries(KAAL_SARP_PLANETS.map((p, i) => [p, lons[i] ?? 0])) as Longitudes;

// Rahu 10° Aries, Ketu 10° Libra.
const ALL_IN_A = at(20, 40, 60, 90, 120, 150, 180);
const ALL_IN_B = at(200, 230, 260, 290, 320, 340, 355);

describe('isInArc', () => {
  it('handles a plain arc, ends included', () => {
    expect(isInArc(100, 10, 190)).toBe(true);
    expect(isInArc(10, 10, 190)).toBe(true);
    expect(isInArc(190, 10, 190)).toBe(true);
    expect(isInArc(200, 10, 190)).toBe(false);
    expect(isInArc(5, 10, 190)).toBe(false);
  });

  it('wraps through 360° → 0°', () => {
    expect(isInArc(355, 350, 170)).toBe(true);
    expect(isInArc(0, 350, 170)).toBe(true);
    expect(isInArc(169.99, 350, 170)).toBe(true);
    expect(isInArc(200, 350, 170)).toBe(false);
    expect(isInArc(349.99, 350, 170)).toBe(false);
    expect(isInArc(200, 170, 350)).toBe(true);
    expect(isInArc(355, 170, 350)).toBe(false);
  });

  it('normalises longitudes outside 0–360', () => {
    expect(isInArc(-5, 350, 170)).toBe(true);
    expect(isInArc(365, 350, 170)).toBe(true);
    expect(isInArc(100, 370, 190)).toBe(true);
  });
});

describe('checkKaalSarp', () => {
  it('finds full Kaal Sarp in Arc A (Rahu to Ketu)', () => {
    const r = checkKaalSarp(chart(10, ALL_IN_A));
    expect(r).toEqual<KaalSarpResult>({
      status: 'full',
      type: 'kaalSarp.type.anant',
      rahuHouse: 1,
      ketuHouse: 7,
      direction: 'udit',
      arc: 'rahuToKetu',
      planetsInside: [...KAAL_SARP_PLANETS],
      planetsOutside: [],
      lagnaInside: false,
      reasons: [KAAL_SARP_REASONS.allInRahuToKetu],
    });
  });

  it('finds full Kaal Sarp in Arc B (Ketu to Rahu)', () => {
    const r = checkKaalSarp(chart(10, ALL_IN_B));
    expect(r).toMatchObject({
      status: 'full',
      arc: 'ketuToRahu',
      direction: 'anudit',
      planetsOutside: [],
      lagnaInside: true,
      reasons: [KAAL_SARP_REASONS.allInKetuToRahu],
    });
  });

  it('finds no dosh when planets are on both sides', () => {
    const r = checkKaalSarp(chart(10, at(20, 50, 100, 200, 250, 300, 330)));
    expect(r).toMatchObject({
      status: 'none',
      type: null,
      arc: null,
      direction: null,
      reasons: [KAAL_SARP_REASONS.spread],
    });
    expect(r.planetsInside).toEqual(['mercury', 'jupiter', 'venus', 'saturn']);
    expect(r.planetsOutside).toEqual(['sun', 'moon', 'mars']);
  });

  it('finds partial Kaal Sarp with one planet outside', () => {
    const r = checkKaalSarp(chart(10, { ...ALL_IN_A, saturn: 250 }));
    expect(r).toMatchObject({
      status: 'partial',
      arc: 'rahuToKetu',
      type: 'kaalSarp.type.anant',
      direction: 'udit',
      planetsOutside: ['saturn'],
      reasons: [KAAL_SARP_REASONS.oneOutside],
    });
  });

  it('finds no dosh with two planets outside in other signs', () => {
    const r = checkKaalSarp(chart(10, { ...ALL_IN_A, venus: 250, saturn: 300 }));
    expect(r.status).toBe('none');
    expect(r.planetsOutside).toEqual(['venus', 'saturn']);
  });

  it('uses degrees: a planet in Rahu’s sign but behind Rahu is outside', () => {
    // Rahu 15° Aries; Sun 5° Aries is on the Ketu-to-Rahu side.
    const r = checkKaalSarp(chart(15, { ...ALL_IN_A, sun: 5 }));
    expect(r).toMatchObject({
      status: 'partial',
      arc: 'rahuToKetu',
      planetsOutside: ['sun'],
      reasons: [KAAL_SARP_REASONS.oneOutside, KAAL_SARP_REASONS.outsideInNodeSign],
    });
  });

  it('is partial when every planet outside shares a sign with Rahu or Ketu', () => {
    // Rahu 15° Aries, Ketu 15° Libra. Sun and Mars in Aries before Rahu, Moon in Libra after Ketu.
    const r = checkKaalSarp(chart(15, at(5, 200, 10, 60, 90, 120, 150)));
    expect(r).toMatchObject({
      status: 'partial',
      arc: 'rahuToKetu',
      planetsOutside: ['sun', 'moon', 'mars'],
      reasons: [KAAL_SARP_REASONS.outsideInNodeSign],
    });
  });

  it('reports partial as none when the partial setting is off', () => {
    const r = checkKaalSarp(chart(10, { ...ALL_IN_A, saturn: 250 }), { partial: false });
    expect(r).toMatchObject({
      status: 'none',
      type: null,
      arc: null,
      planetsOutside: ['saturn'],
      reasons: [KAAL_SARP_REASONS.oneOutside, KAAL_SARP_REASONS.partialNotCounted],
    });
  });

  describe('wrap-around', () => {
    // Rahu 20° Pisces (350°), Ketu 20° Virgo (170°).
    it('full in Arc A across 0°', () => {
      const r = checkKaalSarp(chart(350, at(355, 0, 10, 60, 100, 150, 169)));
      expect(r).toMatchObject({ status: 'full', arc: 'rahuToKetu', rahuHouse: 12 });
      expect(r.type).toBe('kaalSarp.type.sheshnag');
    });

    it('full in Arc B', () => {
      const r = checkKaalSarp(chart(350, at(200, 230, 260, 290, 320, 340, 171)));
      expect(r).toMatchObject({ status: 'full', arc: 'ketuToRahu', direction: 'anudit' });
    });

    it('none when split across the axis', () => {
      const r = checkKaalSarp(chart(350, at(355, 0, 10, 200, 230, 260, 290)));
      expect(r.status).toBe('none');
    });

    it('Rahu just before 0° with a planet just after it in the next sign', () => {
      const r = checkKaalSarp(chart(359.5, at(0.5, 30, 60, 90, 120, 150, 179)));
      expect(r).toMatchObject({ status: 'full', arc: 'rahuToKetu' });
    });
  });

  it('names all 12 types from Rahu’s house', () => {
    for (let house = 1; house <= 12; house++) {
      const rahu = (house - 1) * 30 + 15;
      const planets = at(...[20, 40, 60, 80, 100, 120, 140].map((d) => rahu + d));
      const r = checkKaalSarp(chart(rahu, planets, 0));
      expect(r.status).toBe('full');
      expect(r.rahuHouse).toBe(house);
      expect(r.ketuHouse).toBe(((house + 5) % 12) + 1);
      expect(r.type).toBe(`kaalSarp.type.${KAAL_SARP_TYPES[house - 1] ?? ''}`);
    }
    expect(KAAL_SARP_TYPES).toEqual([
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
    ]);
  });

  it('counts the type from the lagna, not from Aries', () => {
    // Lagna Leo, Rahu in Aries = house 9.
    const r = checkKaalSarp(chart(10, ALL_IN_A, 130));
    expect(r).toMatchObject({ rahuHouse: 9, ketuHouse: 3, type: 'kaalSarp.type.shankhachood' });
  });

  describe('lagna rule', () => {
    it('ignores the lagna when off (default)', () => {
      const r = checkKaalSarp(chart(10, ALL_IN_A, 300));
      expect(r).toMatchObject({ status: 'full', lagnaInside: false });
    });

    it('drops the dosh when on and the lagna is outside', () => {
      const r = checkKaalSarp(chart(10, ALL_IN_A, 300), { requireLagna: true });
      expect(r).toMatchObject({
        status: 'none',
        type: null,
        arc: null,
        direction: null,
        lagnaInside: false,
        reasons: [KAAL_SARP_REASONS.allInRahuToKetu, KAAL_SARP_REASONS.lagnaOutside],
      });
    });

    it('keeps the dosh when on and the lagna is inside', () => {
      const r = checkKaalSarp(chart(10, ALL_IN_A, 100), { requireLagna: true });
      expect(r).toMatchObject({
        status: 'full',
        lagnaInside: true,
        reasons: [KAAL_SARP_REASONS.allInRahuToKetu, KAAL_SARP_REASONS.lagnaInside],
      });
    });

    it('applies to partial too', () => {
      const r = checkKaalSarp(chart(10, { ...ALL_IN_A, saturn: 250 }, 300), {
        requireLagna: true,
      });
      expect(r.status).toBe('none');
      expect(r.reasons).toContain(KAAL_SARP_REASONS.lagnaOutside);
    });
  });

  describe('direction mapping', () => {
    it('defaults to Rahu-to-Ketu = Udit', () => {
      expect(checkKaalSarp(chart(10, ALL_IN_A)).direction).toBe('udit');
      expect(checkKaalSarp(chart(10, ALL_IN_B)).direction).toBe('anudit');
    });

    it('follows the configured mapping', () => {
      const direction = { rahuToKetu: 'anudit', ketuToRahu: 'udit' } as const;
      expect(checkKaalSarp(chart(10, ALL_IN_A), { direction }).direction).toBe('anudit');
      expect(checkKaalSarp(chart(10, ALL_IN_B), { direction }).direction).toBe('udit');
    });

    it('fills a partly given mapping from the default', () => {
      const options = { direction: { ketuToRahu: 'udit' } } as const;
      expect(checkKaalSarp(chart(10, ALL_IN_B), options).direction).toBe('udit');
      expect(checkKaalSarp(chart(10, ALL_IN_A), options).direction).toBe('udit');
    });
  });

  describe('planet on the Rahu–Ketu axis', () => {
    // Sun at exactly Rahu's degree; everything else in Arc B.
    const onRahu = at(10, 230, 260, 290, 320, 340, 355);

    it('counts as inside either arc by default', () => {
      const r = checkKaalSarp(chart(10, onRahu));
      expect(r).toMatchObject({
        status: 'full',
        arc: 'ketuToRahu',
        reasons: [KAAL_SARP_REASONS.allInKetuToRahu, KAAL_SARP_REASONS.onAxis],
      });
    });

    it('also at Ketu’s degree', () => {
      const r = checkKaalSarp(chart(10, { ...ALL_IN_A, saturn: 190 }));
      expect(r.status).toBe('full');
      expect(r.reasons).toContain(KAAL_SARP_REASONS.onAxis);
    });

    it('breaks the pattern when set to outside', () => {
      const r = checkKaalSarp(chart(10, onRahu), { onAxis: 'outside' });
      expect(r).toMatchObject({
        status: 'partial',
        planetsOutside: ['sun'],
        reasons: [
          KAAL_SARP_REASONS.oneOutside,
          KAAL_SARP_REASONS.outsideInNodeSign,
          KAAL_SARP_REASONS.onAxis,
        ],
      });
    });

    it('treats a planet within the orb as on the axis', () => {
      const nearRahu = { ...onRahu, sun: 10.6 }; // 0.6° into Arc A
      expect(checkKaalSarp(chart(10, nearRahu)).status).toBe('partial');
      expect(checkKaalSarp(chart(10, nearRahu), { axisOrb: 1 }).status).toBe('full');
    });

    it('applies to the lagna too', () => {
      const r = checkKaalSarp(chart(10, ALL_IN_A, 190), { requireLagna: true });
      expect(r).toMatchObject({ status: 'full', lagnaInside: true });
      const off = checkKaalSarp(chart(10, ALL_IN_A, 190), {
        requireLagna: true,
        onAxis: 'outside',
      });
      expect(off).toMatchObject({ status: 'none', lagnaInside: false });
    });
  });

  describe('input', () => {
    it('derives Ketu from Rahu when it is not stored', () => {
      const r = checkKaalSarp(chart(10, ALL_IN_A, 0, { ketu: null }));
      expect(r).toMatchObject({ status: 'full', ketuHouse: 7 });
    });

    it('notes an unknown birth time', () => {
      const r = checkKaalSarp(chart(10, ALL_IN_A, 0, { timeUnknown: true }));
      expect(r.reasons).toContain(KAAL_SARP_REASONS.timeUnknown);
    });

    it('rejects a chart without Rahu or one of the seven', () => {
      const c = chart(10, ALL_IN_A);
      expect(() =>
        checkKaalSarp({ ...c, planets: c.planets.filter((p) => p.planet !== 'rahu') }),
      ).toThrow(RangeError);
      expect(() =>
        checkKaalSarp({ ...c, planets: c.planets.filter((p) => p.planet !== 'saturn') }),
      ).toThrow(RangeError);
    });

    it('rejects bad houses and longitudes', () => {
      const c = chart(10, ALL_IN_A);
      const withRahu = (patch: object) => ({
        ...c,
        planets: c.planets.map((p) => (p.planet === 'rahu' ? { ...p, ...patch } : p)),
      });
      expect(() => checkKaalSarp(withRahu({ house: 13 }))).toThrow(RangeError);
      expect(() => checkKaalSarp(withRahu({ longitude: Number.NaN }))).toThrow(RangeError);
    });

    it('takes the API chart as is', () => {
      const fromApi: (c: ChartResult) => KaalSarpResult = checkKaalSarp;
      expect(typeof fromApi).toBe('function');
    });
  });
});

describe('Kaal Sarp strings and tones', () => {
  it('has every key the check can return, in en and hi', () => {
    const keys = [
      ...Object.values(KAAL_SARP_REASONS),
      ...KAAL_SARP_TYPES.map((t) => `kaalSarp.type.${t}`),
      'kaalSarp.status.full',
      'kaalSarp.status.partial',
      'kaalSarp.status.none',
      'kaalSarp.direction.udit',
      'kaalSarp.direction.anudit',
      'kaalSarp.arc.rahuToKetu',
      'kaalSarp.arc.ketuToRahu',
    ];
    const lookup = (tree: unknown, key: string) =>
      key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], tree);
    for (const key of keys) {
      expect({ key, en: typeof lookup(en, key) }).toEqual({ key, en: 'string' });
      expect({ key, hi: typeof lookup(hi, key) }).toEqual({ key, hi: 'string' });
    }
  });

  it('uses the design spec status colours', () => {
    expect(statusTones[kaalSarpTone.full]).toEqual({ bg: '#FBE8E3', fg: '#A2432F' });
    expect(statusTones[kaalSarpTone.partial]).toEqual({ bg: '#FBE8E3', fg: '#A2432F' });
    expect(statusTones[kaalSarpTone.none]).toEqual({ bg: '#E3F3EC', fg: '#1F6B4F' });
  });
});

/**
 * Real charts: positions from the owner's AstroSage reports (Lahiri, mean node), the same golden
 * set the API is checked against (backend/tests/JyotishKalash.UnitTests/Astrology/golden-set.json).
 * Expected Kaal Sarp results are worked out by hand from those degrees.
 */
interface RealChart {
  name: string;
  birth: string;
  lagna: [ZodiacSign, number];
  planets: Record<KaalSarpPlanet | 'rahu' | 'ketu', [ZodiacSign, number]>;
  expected: Partial<KaalSarpResult>;
}

const REAL_CHARTS: RealChart[] = [
  {
    name: 'case-1',
    birth: '1965-03-17 04:45 IST, 25.10N 76.52E',
    lagna: ['capricorn', 26.7058],
    planets: {
      sun: ['pisces', 2.8011],
      moon: ['leo', 26.0758],
      mars: ['leo', 22.4717],
      mercury: ['pisces', 20.1203],
      jupiter: ['aries', 29.2197],
      venus: ['aquarius', 26.1436],
      saturn: ['aquarius', 16.4658],
      rahu: ['taurus', 24.6358],
      ketu: ['scorpio', 24.6358],
    },
    // Moon and Mars in Leo sit on the Rahu-to-Ketu side; the other five on Ketu-to-Rahu.
    expected: {
      status: 'none',
      rahuHouse: 5,
      ketuHouse: 11,
      planetsOutside: ['moon', 'mars'],
    },
  },
  {
    name: 'case-2',
    birth: '1998-04-06 20:15 IST, 25.27N 77.37E',
    lagna: ['libra', 14.8847],
    planets: {
      sun: ['pisces', 22.775],
      moon: ['cancer', 24.7597],
      mars: ['aries', 1.3458],
      mercury: ['pisces', 22.9089],
      jupiter: ['aquarius', 20.6475],
      venus: ['aquarius', 6.5731],
      saturn: ['pisces', 28.64],
      rahu: ['leo', 14.8272],
      ketu: ['aquarius', 14.8272],
    },
    // Venus shares Aquarius with Ketu but at 6°34′ it is behind Ketu (14°50′): sign-wise this
    // looks like a full Kaal Sarp, by degree it is partial.
    expected: {
      status: 'partial',
      type: 'kaalSarp.type.vishdhar',
      rahuHouse: 11,
      ketuHouse: 5,
      arc: 'ketuToRahu',
      direction: 'anudit',
      planetsOutside: ['venus'],
      lagnaInside: false,
      reasons: [KAAL_SARP_REASONS.oneOutside, KAAL_SARP_REASONS.outsideInNodeSign],
    },
  },
  {
    name: 'case-3',
    birth: '1997-12-27 03:15 IST, 21.42N 79.27E',
    lagna: ['libra', 22.7722],
    planets: {
      sun: ['sagittarius', 11.3494],
      moon: ['scorpio', 7.0361],
      mars: ['capricorn', 12.9492],
      mercury: ['scorpio', 23.2689],
      jupiter: ['capricorn', 27.4194],
      venus: ['capricorn', 10.1342],
      saturn: ['pisces', 19.7944],
      rahu: ['leo', 20.1642],
      ketu: ['aquarius', 20.1642],
    },
    // Only Saturn in Pisces is past Ketu.
    expected: {
      status: 'partial',
      type: 'kaalSarp.type.vishdhar',
      rahuHouse: 11,
      ketuHouse: 5,
      arc: 'rahuToKetu',
      direction: 'udit',
      planetsOutside: ['saturn'],
      lagnaInside: true,
      reasons: [KAAL_SARP_REASONS.oneOutside],
    },
  },
  {
    name: 'case-4',
    birth: '1988-08-30 04:30 IST, 26.22N 78.18E',
    lagna: ['cancer', 23.3586],
    planets: {
      sun: ['leo', 13.1081],
      moon: ['pisces', 18.4344],
      mars: ['pisces', 17.6853],
      mercury: ['virgo', 5.0114],
      jupiter: ['taurus', 11.3567],
      venus: ['gemini', 27.4967],
      saturn: ['sagittarius', 2.2336],
      rahu: ['aquarius', 20.6525],
      ketu: ['leo', 20.6525],
    },
    // Rahu-to-Ketu arc wraps through 0°; Mercury and Saturn are on the other side.
    expected: {
      status: 'none',
      rahuHouse: 8,
      ketuHouse: 2,
      planetsOutside: ['mercury', 'saturn'],
    },
  },
];

function realChart(c: RealChart): KaalSarpInput {
  const lon = ([sign, deg]: [ZodiacSign, number]) => ZODIAC_SIGNS.indexOf(sign) * 30 + deg;
  const lagna = lon(c.lagna);
  return {
    lagna: { longitude: lagna },
    planets: Object.entries(c.planets).map(([planet, pos]) => ({
      planet: planet as Planet,
      longitude: lon(pos),
      house: houseFrom(lagna, lon(pos)),
    })),
  };
}

describe('real charts', () => {
  it.each(REAL_CHARTS)('$name', (c) => {
    expect(checkKaalSarp(realChart(c))).toMatchObject(c.expected);
  });
});
