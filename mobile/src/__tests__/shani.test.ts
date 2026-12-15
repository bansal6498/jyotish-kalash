import {
  DEFAULT_SHANI_OPTIONS,
  SHANI_REASONS,
  dhaiyaSigns,
  dhaiyaTypeKey,
  getShaniStatus,
  getShaniTimeline,
  houseFromMoon,
  sadeSatiPhaseKey,
  sadeSatiSigns,
  shaniTimelineStatusKey,
  shaniTone,
  zonedTimeToUtc,
} from '@/features/astrology/shani';
import { ZODIAC_SIGNS, type TransitTable, type ZodiacSign } from '@/features/astrology/types';
import en from '@/i18n/locales/en.json';
import hi from '@/i18n/locales/hi.json';
import { statusTones } from '@/theme/colors';

const shift = (sign: ZodiacSign, by: number): ZodiacSign =>
  ZODIAC_SIGNS[(ZODIAC_SIGNS.indexOf(sign) + by + 12) % 12] ?? sign;

/**
 * A made-up Saturn path for Moon in Cancer (12th Gemini, 2nd Leo, 4th Libra, 8th Aquarius) with a
 * retrograde loop in each of phase 1, phase 3 and the Kantak Dhaiya. `by` rotates every sign so the
 * same path fits any Moon sign.
 */
function table(by = 0): TransitTable {
  const s = (sign: ZodiacSign) => shift(sign, by);
  const ingress = (time: string, sign: ZodiacSign, retrograde = false) => ({
    time,
    sign: s(sign),
    retrograde,
  });
  return {
    planet: 'saturn',
    from: '2000-01-01T00:00:00Z',
    to: '2021-01-01T00:00:00Z',
    startSign: s('taurus'),
    startRetrograde: false,
    ingresses: [
      ingress('2001-01-01T00:00:00Z', 'gemini'),
      ingress('2001-06-01T00:00:00Z', 'taurus', true),
      ingress('2001-11-01T00:00:00Z', 'gemini'),
      ingress('2003-06-01T00:00:00Z', 'cancer'),
      ingress('2005-01-01T00:00:00Z', 'leo'),
      ingress('2005-05-01T00:00:00Z', 'cancer', true),
      ingress('2005-10-01T00:00:00Z', 'leo'),
      ingress('2007-09-01T00:00:00Z', 'virgo'),
      ingress('2009-09-01T00:00:00Z', 'libra'),
      ingress('2010-01-01T00:00:00Z', 'virgo', true),
      ingress('2010-07-01T00:00:00Z', 'libra'),
      ingress('2012-01-01T00:00:00Z', 'scorpio'),
      ingress('2014-01-01T00:00:00Z', 'sagittarius'),
      ingress('2016-06-01T00:00:00Z', 'capricorn'),
      ingress('2018-01-01T00:00:00Z', 'aquarius'),
      ingress('2020-06-01T00:00:00Z', 'pisces'),
    ],
    stations: [
      { time: '2001-04-01T00:00:00Z', retrograde: true },
      { time: '2001-09-01T00:00:00Z', retrograde: false },
      { time: '2005-03-01T00:00:00Z', retrograde: true },
      { time: '2005-08-01T00:00:00Z', retrograde: false },
      { time: '2009-11-01T00:00:00Z', retrograde: true },
      { time: '2010-04-01T00:00:00Z', retrograde: false },
    ],
  };
}

const at = (iso: string) => new Date(iso);
const iso = (d: Date | null) => d?.toISOString() ?? null;
const cancer = { moonSign: 'cancer' as const };

describe('signs counted from the Moon', () => {
  it.each(ZODIAC_SIGNS.map((moon, i) => [moon, i] as const))(
    'Moon in %s: 12th / 1st / 2nd and 4th / 8th',
    (moon, i) => {
      const sign = (offset: number) => ZODIAC_SIGNS[(i + offset) % 12];
      expect(sadeSatiSigns(moon)).toEqual([sign(11), moon, sign(1)]);
      expect(dhaiyaSigns(moon)).toEqual({ kantak: sign(3), ashtama: sign(7) });
      expect(houseFromMoon(sign(11) ?? moon, moon)).toBe(12);
      expect(houseFromMoon(moon, moon)).toBe(1);
      expect(houseFromMoon(sign(1) ?? moon, moon)).toBe(2);
      expect(houseFromMoon(sign(3) ?? moon, moon)).toBe(4);
      expect(houseFromMoon(sign(7) ?? moon, moon)).toBe(8);
    },
  );

  it('wraps past Pisces and before Aries', () => {
    expect(sadeSatiSigns('aries')).toEqual(['pisces', 'aries', 'taurus']);
    expect(sadeSatiSigns('pisces')).toEqual(['aquarius', 'pisces', 'aries']);
    expect(dhaiyaSigns('pisces')).toEqual({ kantak: 'gemini', ashtama: 'libra' });
    expect(dhaiyaSigns('capricorn')).toEqual({ kantak: 'aries', ashtama: 'leo' });
  });

  it.each(ZODIAC_SIGNS.map((moon, i) => [moon, i] as const))(
    'Moon in %s: the same path gives the same phases',
    (moon, i) => {
      const t = table(i - ZODIAC_SIGNS.indexOf('cancer'));
      const phase = (date: string) => getShaniStatus({ moonSign: moon }, at(date), t);
      expect(phase('2002-01-01T00:00:00Z').sadeSati.phase).toBe(1);
      expect(phase('2004-01-01T00:00:00Z').sadeSati.phase).toBe(2);
      expect(phase('2006-01-01T00:00:00Z').sadeSati.phase).toBe(3);
      expect(phase('2011-01-01T00:00:00Z').dhaiya.type).toBe('kantak');
      expect(phase('2019-01-01T00:00:00Z').dhaiya.type).toBe('ashtama');
      expect(phase('2013-01-01T00:00:00Z').reasons).toEqual([SHANI_REASONS.none]);
    },
  );
});

describe('getShaniStatus', () => {
  const t = table();

  it('phase 1: Saturn in the 12th', () => {
    const s = getShaniStatus(cancer, at('2002-01-01T00:00:00Z'), t);
    expect(s.saturnSign).toBe('gemini');
    expect(s.house).toBe(12);
    expect(s.sadeSati).toEqual({
      active: true,
      phase: 1,
      paused: false,
      cycleStart: at('2001-01-01T00:00:00Z'),
      cycleEnd: at('2007-09-01T00:00:00Z'),
      phaseStart: at('2001-11-01T00:00:00Z'),
      phaseEnd: at('2003-06-01T00:00:00Z'),
    });
    expect(s.dhaiya.active).toBe(false);
    expect(s.reasons).toEqual([SHANI_REASONS.sadeSatiPhase1]);
  });

  it('phase 2: Saturn in the Moon sign', () => {
    const s = getShaniStatus(cancer, at('2004-01-01T00:00:00Z'), t);
    expect(s.sadeSati.phase).toBe(2);
    expect(s.sadeSati.active).toBe(true);
    expect(iso(s.sadeSati.phaseStart)).toBe('2003-06-01T00:00:00.000Z');
    expect(iso(s.sadeSati.phaseEnd)).toBe('2005-01-01T00:00:00.000Z');
    expect(s.reasons).toEqual([SHANI_REASONS.sadeSatiPhase2]);
  });

  it('phase 3: Saturn in the 2nd', () => {
    const s = getShaniStatus(cancer, at('2006-01-01T00:00:00Z'), t);
    expect(s.sadeSati.phase).toBe(3);
    expect(s.saturnSign).toBe('leo');
    expect(s.reasons).toEqual([SHANI_REASONS.sadeSatiPhase3]);
  });

  it('a retrograde step back into phase 2 still reads phase 2, same cycle', () => {
    const s = getShaniStatus(cancer, at('2005-06-01T00:00:00Z'), t);
    expect(s.sadeSati.phase).toBe(2);
    expect(s.saturnRetrograde).toBe(true);
    expect(iso(s.sadeSati.cycleStart)).toBe('2001-01-01T00:00:00.000Z');
    expect(iso(s.sadeSati.cycleEnd)).toBe('2007-09-01T00:00:00.000Z');
    expect(s.reasons).toEqual([SHANI_REASONS.sadeSatiPhase2, SHANI_REASONS.retrograde]);
  });

  it('a retrograde loop back into the 11th pauses the cycle without ending it', () => {
    const s = getShaniStatus(cancer, at('2001-07-01T00:00:00Z'), t);
    expect(s.saturnSign).toBe('taurus');
    expect(s.sadeSati.active).toBe(false);
    expect(s.sadeSati.paused).toBe(true);
    expect(s.sadeSati.phase).toBeNull();
    expect(iso(s.sadeSati.cycleStart)).toBe('2001-01-01T00:00:00.000Z');
    expect(s.saturnRetrograde).toBe(true);
    expect(s.reasons).toEqual([SHANI_REASONS.sadeSatiPaused, SHANI_REASONS.retrograde]);
  });

  it('Kantak Dhaiya: Saturn in the 4th', () => {
    const s = getShaniStatus(cancer, at('2011-01-01T00:00:00Z'), t);
    expect(s.dhaiya).toEqual({
      active: true,
      type: 'kantak',
      paused: false,
      start: at('2009-09-01T00:00:00Z'),
      end: at('2012-01-01T00:00:00Z'),
    });
    expect(s.sadeSati.active).toBe(false);
    expect(s.reasons).toEqual([SHANI_REASONS.kantak]);
  });

  it('a retrograde loop out of the 4th pauses the Dhaiya', () => {
    const s = getShaniStatus(cancer, at('2010-03-01T00:00:00Z'), t);
    expect(s.dhaiya.active).toBe(false);
    expect(s.dhaiya.paused).toBe(true);
    expect(s.dhaiya.type).toBe('kantak');
    expect(s.reasons).toEqual([SHANI_REASONS.dhaiyaPaused, SHANI_REASONS.retrograde]);
  });

  it('Ashtama Dhaiya: Saturn in the 8th', () => {
    const s = getShaniStatus(cancer, at('2019-01-01T00:00:00Z'), t);
    expect(s.dhaiya.type).toBe('ashtama');
    expect(s.dhaiya.active).toBe(true);
    expect(iso(s.dhaiya.start)).toBe('2018-01-01T00:00:00.000Z');
    expect(iso(s.dhaiya.end)).toBe('2020-06-01T00:00:00.000Z');
    expect(s.reasons).toEqual([SHANI_REASONS.ashtama]);
  });

  it('neither applies', () => {
    const s = getShaniStatus(cancer, at('2013-01-01T00:00:00Z'), t);
    expect(s.saturnSign).toBe('scorpio');
    expect(s.house).toBe(5);
    expect(s.sadeSati.active).toBe(false);
    expect(s.sadeSati.cycleStart).toBeNull();
    expect(s.dhaiya.active).toBe(false);
    expect(s.dhaiya.type).toBeNull();
    expect(s.saturnRetrograde).toBe(false);
    expect(s.reasons).toEqual([SHANI_REASONS.none]);
  });

  it('a check date exactly on an ingress belongs to the new sign', () => {
    const before = getShaniStatus(cancer, at('2003-05-31T23:59:00Z'), t);
    const on = getShaniStatus(cancer, at('2003-06-01T00:00:00Z'), t);
    expect(before.sadeSati.phase).toBe(1);
    expect(on.sadeSati.phase).toBe(2);
    expect(on.saturnSign).toBe('cancer');

    const start = getShaniStatus(cancer, at('2001-01-01T00:00:00Z'), t);
    expect(start.sadeSati.phase).toBe(1);
    const end = getShaniStatus(cancer, at('2007-09-01T00:00:00Z'), t);
    expect(end.sadeSati.active).toBe(false);
    expect(end.reasons).toEqual([SHANI_REASONS.none]);
  });

  it('outside the table', () => {
    for (const date of ['1999-12-31T23:59:00Z', '2021-01-01T00:00:00Z']) {
      const s = getShaniStatus(cancer, at(date), t);
      expect(s.saturnSign).toBeNull();
      expect(s.saturnRetrograde).toBeNull();
      expect(s.sadeSati.active).toBe(false);
      expect(s.reasons).toEqual([SHANI_REASONS.outOfRange]);
    }
  });

  it('rejects bad input', () => {
    expect(() => getShaniStatus(cancer, new Date(NaN), t)).toThrow(RangeError);
    expect(() =>
      getShaniStatus({ moonSign: 'ophiuchus' as ZodiacSign }, at('2004-01-01T00:00:00Z'), t),
    ).toThrow(RangeError);
    expect(() => getShaniStatus(cancer, at('2004-01-01T00:00:00Z'), { ...t, to: t.from })).toThrow(
      RangeError,
    );
  });
});

describe('getShaniTimeline', () => {
  const t = table();
  const range = { from: at('2000-06-01T00:00:00Z'), to: at('2021-01-01T00:00:00Z') };

  it('keeps a cycle with retrograde loops whole, with its segments and phase spans', () => {
    const line = getShaniTimeline(cancer, t, { ...range, now: at('2004-01-01T00:00:00Z') });
    expect(line.sadeSati).toHaveLength(1);
    const [cycle] = line.sadeSati;
    expect(iso(cycle?.start ?? null)).toBe('2001-01-01T00:00:00.000Z');
    expect(iso(cycle?.end ?? null)).toBe('2007-09-01T00:00:00.000Z');
    expect(cycle?.status).toBe('current');
    expect(cycle?.segments.map((s) => [s.sign, s.phase])).toEqual([
      ['gemini', 1],
      ['taurus', null],
      ['gemini', 1],
      ['cancer', 2],
      ['leo', 3],
      ['cancer', 2],
      ['leo', 3],
    ]);
    expect(cycle?.segments[1]?.enteredRetrograde).toBe(true);
    expect(cycle?.phases.map((p) => [p.phase, iso(p.start), iso(p.end)])).toEqual([
      [1, '2001-01-01T00:00:00.000Z', '2003-06-01T00:00:00.000Z'],
      [2, '2003-06-01T00:00:00.000Z', '2005-10-01T00:00:00.000Z'],
      [3, '2005-01-01T00:00:00.000Z', '2007-09-01T00:00:00.000Z'],
    ]);
  });

  it('lists Dhaiya periods in order, loops kept inside', () => {
    const line = getShaniTimeline(cancer, t, { ...range, now: at('2004-01-01T00:00:00Z') });
    expect(line.dhaiya.map((d) => [d.type, iso(d.start), iso(d.end), d.status])).toEqual([
      ['kantak', '2009-09-01T00:00:00.000Z', '2012-01-01T00:00:00.000Z', 'upcoming'],
      ['ashtama', '2018-01-01T00:00:00.000Z', '2020-06-01T00:00:00.000Z', 'upcoming'],
    ]);
    expect(line.dhaiya[0]?.segments.map((s) => s.inside)).toEqual([true, false, true]);
    expect(line.coversRange).toBe(true);
  });

  it('marks past / current / upcoming against now', () => {
    const line = getShaniTimeline(cancer, t, { ...range, now: at('2011-01-01T00:00:00Z') });
    expect(line.sadeSati[0]?.status).toBe('past');
    expect(line.dhaiya.map((d) => d.status)).toEqual(['current', 'upcoming']);
  });

  it('a shorter loop limit splits the cycle at a long loop', () => {
    const line = getShaniTimeline(cancer, t, { ...range, maxLoopDays: 100 });
    expect(line.sadeSati.map((c) => [iso(c.start), iso(c.end)])).toEqual([
      ['2001-01-01T00:00:00.000Z', '2001-06-01T00:00:00.000Z'],
      ['2001-11-01T00:00:00.000Z', '2007-09-01T00:00:00.000Z'],
    ]);
  });

  it('only returns what overlaps the range', () => {
    const line = getShaniTimeline(cancer, t, {
      from: at('2008-01-01T00:00:00Z'),
      to: at('2015-01-01T00:00:00Z'),
    });
    expect(line.sadeSati).toHaveLength(0);
    expect(line.dhaiya.map((d) => d.type)).toEqual(['kantak']);
  });

  it('defaults to birth + 100 years and flags a range past the table', () => {
    const line = getShaniTimeline(
      {
        moonSign: 'cancer',
        birth: { birthDate: '2000-03-15', birthTime: '10:30:00', timeZoneId: 'Asia/Kolkata' },
      },
      t,
    );
    expect(iso(line.from)).toBe('2000-03-15T05:00:00.000Z');
    expect(iso(line.to)).toBe('2100-03-15T05:00:00.000Z');
    expect(line.coversRange).toBe(false);
    expect(DEFAULT_SHANI_OPTIONS.lifetimeYears).toBe(100);
  });

  it('a cycle running at the table start is flagged', () => {
    const line = getShaniTimeline({ moonSign: 'taurus' }, t, range);
    expect(line.sadeSati[0]?.startsBeforeTable).toBe(true);
  });

  it('needs a birth moment or a start', () => {
    expect(() => getShaniTimeline(cancer, t)).toThrow(RangeError);
  });
});

describe('zonedTimeToUtc', () => {
  it('applies the zone offset, historical and DST rules included', () => {
    expect(zonedTimeToUtc('1990-05-15', '10:30:00', 'Asia/Kolkata').toISOString()).toBe(
      '1990-05-15T05:00:00.000Z',
    );
    // India used +06:30 war time in 1943.
    expect(zonedTimeToUtc('1943-06-01', '12:00:00', 'Asia/Kolkata').toISOString()).toBe(
      '1943-06-01T05:30:00.000Z',
    );
    expect(zonedTimeToUtc('2020-07-01', '12:00', 'America/New_York').toISOString()).toBe(
      '2020-07-01T16:00:00.000Z',
    );
    expect(zonedTimeToUtc('2020-01-01', null, 'UTC').toISOString()).toBe(
      '2020-01-01T12:00:00.000Z',
    );
  });
});

describe('labels and tones', () => {
  type Tree = { [key: string]: string | Tree };
  const lookup = (tree: Tree, key: string) =>
    key
      .split('.')
      .reduce<string | Tree | undefined>(
        (node, part) => (typeof node === 'object' ? node[part] : undefined),
        tree,
      );

  it('every key exists in English and Hindi', () => {
    const keys = [
      ...Object.values(SHANI_REASONS),
      ...Object.values(sadeSatiPhaseKey),
      ...Object.values(dhaiyaTypeKey),
      ...Object.values(shaniTimelineStatusKey),
      'shani.sadeSati',
      'shani.dhaiyaTitle',
      'shani.active',
      'shani.notActive',
    ];
    for (const key of keys) {
      expect(typeof lookup(en as Tree, key)).toBe('string');
      expect(typeof lookup(hi as Tree, key)).toBe('string');
    }
    expect(hi.shani.sadeSati).toBe('साढ़े साती');
    expect(hi.shani.dhaiyaTitle).toBe('ढैय्या');
    expect(hi.shani.dhaiya).toEqual({ kantak: 'कंटक शनि', ashtama: 'अष्टम शनि' });
  });

  it('active is the dosha tone, not active the clear tone', () => {
    expect(statusTones[shaniTone(true)]).toEqual({ bg: '#FBE8E3', fg: '#A2432F' });
    expect(statusTones[shaniTone(false)]).toEqual({ bg: '#E3F3EC', fg: '#1F6B4F' });
  });
});
