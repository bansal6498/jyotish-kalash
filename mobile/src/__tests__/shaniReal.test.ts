import reference from '@/__tests__/fixtures/saturn-ingresses-reference.json';
import tableJson from '@/__tests__/fixtures/saturn-table.json';
import {
  getShaniStatus,
  getShaniTimeline,
  type ShaniDayEdge,
  type ShaniKundli,
} from '@/features/astrology/shani';
import { ZODIAC_SIGNS, transitTableSchema, type ZodiacSign } from '@/features/astrology/types';

// The Saturn table as GET /transits/saturn serves it (VedAstro, Lahiri), checked against published
// almanac dates and the golden-set charts (AstroSage, Lahiri).

const table = transitTableSchema.parse(tableJson);
const DAY_MS = 86_400_000;
const IST_MS = 330 * 60_000;

/** IST calendar date of an instant. */
const istDate = (value: Date | string) =>
  new Date(new Date(value).getTime() + IST_MS).toISOString().slice(0, 10);

/** `actual` falls on `expected` (an IST date) give or take `days`. */
function expectNear(actual: Date | null | undefined, expected: string, days = 1) {
  expect(actual).toBeInstanceOf(Date);
  const diff = Math.abs(Date.parse(istDate(actual ?? new Date(NaN))) - Date.parse(expected));
  if (diff > days * DAY_MS) {
    throw new Error(
      `${istDate(actual ?? new Date(NaN))} is not within ${String(days)} day(s) of ${expected}`,
    );
  }
}

describe('Saturn table vs published ingress dates', () => {
  const first = reference.ingresses[0]?.date ?? '';
  const last = reference.ingresses[reference.ingresses.length - 1]?.date ?? '';
  const inWindow = table.ingresses.filter((i) => {
    const date = istDate(i.time);
    return date >= first && date <= last;
  });

  it('has the same sign changes, retrograde re-entries included, in order', () => {
    expect(inWindow.map((i) => [i.sign, i.retrograde])).toEqual(
      reference.ingresses.map((r) => [r.sign, r.retrograde]),
    );
  });

  it.each(reference.ingresses.map((r) => [r.date, r.sign] as const))(
    '%s %s within a day',
    (date, sign) => {
      const match = inWindow.find(
        (i) =>
          i.sign === sign && Math.abs(Date.parse(istDate(i.time)) - Date.parse(date)) <= DAY_MS,
      );
      expect(match).toBeDefined();
    },
  );

  it('covers births 1900–2100 plus 100 years', () => {
    expect(Date.parse(table.from)).toBeLessThanOrEqual(Date.parse('1900-01-01T00:00:00Z'));
    expect(Date.parse(table.to)).toBeGreaterThanOrEqual(Date.parse('2200-12-31T00:00:00Z'));
  });

  it.each([
    ['2025-07-13', true],
    ['2025-11-28', false],
    ['2026-07-27', true],
    ['2026-12-11', false],
    ['2027-08-09', true],
    ['2027-12-24', false],
  ] as const)('station on %s (retrograde: %s) within a day', (date, retrograde) => {
    const match = table.stations.find(
      (s) => Math.abs(Date.parse(istDate(s.time)) - Date.parse(date)) <= DAY_MS,
    );
    expect(match?.retrograde).toBe(retrograde);
  });

  it('alternates retrograde and direct stations, about every 4–8 months', () => {
    table.stations.forEach((s, i) => {
      const next = table.stations[i + 1];
      if (!next) return;
      expect(next.retrograde).toBe(!s.retrograde);
      const days = (Date.parse(next.time) - Date.parse(s.time)) / DAY_MS;
      expect(days).toBeGreaterThan(100);
      expect(days).toBeLessThan(260);
    });
  });
});

interface Golden {
  name: string;
  kundli: ShaniKundli & { birth: NonNullable<ShaniKundli['birth']> };
  /** Saturn's natal sign in the AstroSage chart. */
  natalSaturn: ZodiacSign;
}

const golden: Golden[] = [
  {
    name: 'case-1',
    kundli: {
      moonSign: 'leo',
      birth: { birthDate: '1965-03-17', birthTime: '04:45:00', timeZoneId: 'Asia/Kolkata' },
    },
    natalSaturn: 'aquarius',
  },
  {
    name: 'case-2',
    kundli: {
      moonSign: 'cancer',
      birth: { birthDate: '1998-04-06', birthTime: '20:15:00', timeZoneId: 'Asia/Kolkata' },
    },
    natalSaturn: 'pisces',
  },
  {
    name: 'case-3',
    kundli: {
      moonSign: 'scorpio',
      birth: { birthDate: '1997-12-27', birthTime: '03:15:00', timeZoneId: 'Asia/Kolkata' },
    },
    natalSaturn: 'pisces',
  },
  {
    name: 'case-4',
    kundli: {
      moonSign: 'pisces',
      birth: { birthDate: '1988-08-30', birthTime: '04:30:00', timeZoneId: 'Asia/Kolkata' },
    },
    natalSaturn: 'sagittarius',
  },
];

const byName = (name: string) => {
  const g = golden.find((c) => c.name === name);
  if (!g) throw new Error(name);
  return g;
};
const NOW = new Date('2026-12-08T06:30:00Z');

describe('golden-set charts', () => {
  it.each(golden.map((g) => [g.name, g] as const))('%s: natal Saturn sign matches', (_, g) => {
    const line = getShaniTimeline(g.kundli, table, { now: NOW });
    const atBirth = getShaniStatus(g.kundli, line.from, table);
    expect(atBirth.saturnSign).toBe(g.natalSaturn);
    expect(line.coversRange).toBe(true);
  });

  it('case-1 (Moon Leo): Ashtama Shani now, through the 2027 loop to Feb 2028', () => {
    const { kundli } = byName('case-1');
    const now = getShaniStatus(kundli, NOW, table);
    expect(now.saturnSign).toBe('pisces');
    expect(now.dhaiya.active).toBe(true);
    expect(now.dhaiya.type).toBe('ashtama');
    expectNear(now.dhaiya.start, '2025-03-29');
    expectNear(now.dhaiya.end, '2028-02-23');
    expect(now.sadeSati.active).toBe(false);
  });

  it('case-2 (Moon Cancer): nothing now; Sade Sati 2032–2039 and Kantak 2041–2044 ahead', () => {
    const { kundli } = byName('case-2');
    // Saturn is retrograde until 11 Dec 2026.
    expect(getShaniStatus(kundli, NOW, table).reasons).toEqual([
      'shani.reason.none',
      'shani.reason.retrograde',
    ]);
    const line = getShaniTimeline(kundli, table, { now: NOW });
    const next = line.sadeSati.find((c) => c.status === 'upcoming');
    expectNear(next?.start, '2032-05-30');
    expectNear(next?.end, '2039-07-13');
    expect(next?.phases.map((p) => p.phase)).toEqual([1, 2, 3]);
    const kantak = line.dhaiya.find((d) => d.type === 'kantak' && d.status === 'upcoming');
    expectNear(kantak?.start, '2041-01-28');
    expectNear(kantak?.end, '2044-08-30');
  });

  it('case-3 (Moon Scorpio): Sade Sati 2011–2020 and Kantak 2022–2025 are past', () => {
    const { kundli } = byName('case-3');
    const line = getShaniTimeline(kundli, table, { now: NOW });
    const cycle = line.sadeSati.find((c) => istDate(c.start).startsWith('2011'));
    expectNear(cycle?.start, '2011-11-15');
    expectNear(cycle?.end, '2020-01-24');
    expect(cycle?.status).toBe('past');
    // Libra → Virgo (R) → Libra → Scorpio → Sagittarius → Scorpio (R) → Sagittarius.
    expect(cycle?.segments.map((s) => s.phase)).toEqual([1, null, 1, 2, 3, 2, 3]);
    const kantak = line.dhaiya.find((d) => d.type === 'kantak' && istDate(d.start) >= '2022');
    expectNear(kantak?.start, '2022-04-29');
    expectNear(kantak?.end, '2025-03-29');
    expect(kantak?.status).toBe('past');
  });

  it('case-4 (Moon Pisces): Sade Sati phase 2 now; one cycle 2022–2030 across the 2022 loop', () => {
    const { kundli } = byName('case-4');
    const now = getShaniStatus(kundli, NOW, table);
    expect(now.sadeSati.active).toBe(true);
    expect(now.sadeSati.phase).toBe(2);
    expectNear(now.sadeSati.cycleStart, '2022-04-29');
    expectNear(now.sadeSati.cycleEnd, '2030-04-17');
    expectNear(now.sadeSati.phaseStart, '2025-03-29');
    expectNear(now.sadeSati.phaseEnd, '2027-06-03');

    const line = getShaniTimeline(kundli, table, { now: NOW });
    expect(line.sadeSati.map((c) => [istDate(c.start).slice(0, 4), c.status])).toEqual([
      ['1993', 'past'],
      ['2022', 'current'],
      ['2052', 'upcoming'],
      ['2081', 'upcoming'],
    ]);
    expectNear(line.sadeSati[0]?.end, '2000-06-07');
    expectNear(line.sadeSati[2]?.start, '2052-02-25');
    expectNear(line.sadeSati[2]?.end, '2059-05-28');
  });
});

describe('speed', () => {
  it('a lifetime timeline and a status check stay well under a frame', () => {
    const kundli = byName('case-4').kundli;
    // A fresh copy so the parse-and-cache cost is counted.
    const fresh = transitTableSchema.parse(structuredClone(tableJson));
    const t0 = performance.now();
    getShaniTimeline(kundli, fresh, { now: NOW });
    const cold = performance.now() - t0;

    const t1 = performance.now();
    for (const moonSign of ZODIAC_SIGNS)
      getShaniTimeline({ ...kundli, moonSign }, fresh, { now: NOW });
    const warm = (performance.now() - t1) / ZODIAC_SIGNS.length;

    const t2 = performance.now();
    for (let i = 0; i < 1000; i += 1)
      getShaniStatus(kundli, new Date(NOW.getTime() + i * DAY_MS), fresh);
    const status = (performance.now() - t2) / 1000;

    expect(cold).toBeLessThan(50);
    expect(warm).toBeLessThan(10);
    expect(status).toBeLessThan(1);
  });
});

// Reference run for Baran, 23 Dec 1990 00:05 (Moon Aquarius), from an external almanac. Its dates are
// whole days: first and last day Saturn sits in the sign.
describe('Moon Aquarius reference (Baran, 23 Dec 1990)', () => {
  const kundli: ShaniKundli = {
    moonSign: 'aquarius',
    birth: { birthDate: '1990-12-23', birthTime: '00:05:00', timeZoneId: 'Asia/Kolkata' },
  };
  const line = getShaniTimeline(kundli, table, { now: NOW });
  const day = (d: Date, edge: ShaniDayEdge) =>
    new Date(d.getTime() + (edge === 'start' ? 1 : -1) * 43_200_000).toLocaleDateString('en-CA', {
      timeZone: 'Asia/Kolkata',
    });
  const segments = line.sadeSati.flatMap((c) => c.segments).filter((s) => s.phase !== null);

  // [sign, phase, first day, last day]
  const expected: [string, number, string, string][] = [
    ['capricorn', 1, '1990-12-15', '1993-03-05'],
    ['aquarius', 2, '1993-03-06', '1993-10-15'],
    ['capricorn', 1, '1993-10-16', '1993-11-09'],
    ['aquarius', 2, '1993-11-10', '1995-06-01'],
    ['pisces', 3, '1995-06-02', '1995-08-09'],
    ['aquarius', 2, '1995-08-10', '1996-02-16'],
    ['pisces', 3, '1996-02-17', '1998-04-17'],
    ['capricorn', 1, '2020-01-24', '2022-04-28'],
    ['aquarius', 2, '2022-04-29', '2022-07-12'],
    ['capricorn', 1, '2022-07-13', '2023-01-17'],
    ['aquarius', 2, '2023-01-18', '2025-03-29'],
    ['pisces', 3, '2025-03-30', '2027-06-02'],
    ['pisces', 3, '2027-10-20', '2028-02-23'],
    ['capricorn', 1, '2049-12-04', '2052-02-24'],
    ['aquarius', 2, '2052-02-25', '2054-05-14'],
    ['pisces', 3, '2054-05-15', '2054-09-01'],
    ['aquarius', 2, '2054-09-02', '2055-02-05'],
    ['pisces', 3, '2055-02-06', '2057-04-06'],
  ];

  it.each(expected)('%s (phase %i) %s to %s', (sign, phase, first, last) => {
    const seg = segments.find(
      (s) =>
        s.sign === sign &&
        day(s.start, 'start') >= first.slice(0, 8) &&
        s.phase === phase &&
        Math.abs(Date.parse(day(s.start, 'start')) - Date.parse(first)) <= DAY_MS,
    );
    expect(seg).toBeDefined();
    if (!seg) return;
    // Day-edge cases within an hour or two of noon can land a day either side of the almanac.
    expect(Math.abs(Date.parse(day(seg.start, 'start')) - Date.parse(first))).toBeLessThanOrEqual(
      DAY_MS,
    );
    expect(Math.abs(Date.parse(day(seg.end, 'end')) - Date.parse(last))).toBeLessThanOrEqual(
      DAY_MS,
    );
  });

  it('current phase: Saturn in Pisces, setting, until 2 Jun 2027', () => {
    const s = getShaniStatus(kundli, NOW, table);
    expect(s.sadeSati.phase).toBe(3);
    expect(day(s.sadeSati.phaseStart as Date, 'start')).toBe('2025-03-30');
    expect(day(s.sadeSati.phaseEnd as Date, 'end')).toBe('2027-06-02');
  });

  // Every Small Panoti row of the almanac: [type, first day, last day] of each stay inside the sign.
  const dhaiyaExpected: [string, string, string][] = [
    ['kantak', '2000-06-07', '2002-07-22'],
    ['kantak', '2003-01-09', '2003-04-07'],
    ['ashtama', '2009-09-10', '2011-11-14'],
    ['ashtama', '2012-05-16', '2012-08-03'],
    ['kantak', '2029-08-08', '2029-10-05'],
    ['kantak', '2030-04-17', '2032-05-30'],
    ['ashtama', '2038-10-23', '2039-04-05'],
    ['ashtama', '2039-07-13', '2041-01-27'],
    ['ashtama', '2041-02-06', '2041-09-25'],
    ['kantak', '2059-05-28', '2061-07-10'],
    ['kantak', '2062-02-14', '2062-03-06'],
    ['ashtama', '2068-08-30', '2070-11-04'],
    ['kantak', '2088-07-18', '2088-10-30'],
    ['kantak', '2089-04-06', '2090-09-18'],
    ['kantak', '2090-10-25', '2091-05-20'],
    ['ashtama', '2097-10-12', '2098-05-02'],
    ['ashtama', '2098-06-20', '2099-12-25'],
    ['ashtama', '2100-03-18', '2100-09-16'],
  ];

  it('every Kantak and Ashtama stay matches the almanac within a day', () => {
    // The default range ends at age 100 (Dec 2090); the almanac runs to 2100.
    const long = getShaniTimeline(kundli, table, {
      now: NOW,
      to: new Date('2101-01-01T00:00:00Z'),
    });
    const stays = long.dhaiya.flatMap((d) =>
      d.segments.filter((x) => x.inside).map((x) => ({ type: d.type, seg: x })),
    );
    const diff = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b));
    const missing = dhaiyaExpected.filter(
      ([type, first, last]) =>
        !stays.some(
          ({ type: t, seg }) =>
            t === type &&
            diff(day(seg.start, 'start'), first) <= DAY_MS &&
            diff(day(seg.end, 'end'), last) <= DAY_MS,
        ),
    );
    expect(missing).toEqual([]);
  });
});
