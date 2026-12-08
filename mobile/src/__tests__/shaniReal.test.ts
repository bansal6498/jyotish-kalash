import reference from '@/__tests__/fixtures/saturn-ingresses-reference.json';
import tableJson from '@/__tests__/fixtures/saturn-table.json';
import { getShaniStatus, getShaniTimeline, type ShaniKundli } from '@/features/astrology/shani';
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
