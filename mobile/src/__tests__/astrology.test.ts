import type { TFunction } from 'i18next';
import { panchangDate, tithiAtBirth } from '@/features/astrology/panchangAtBirth';
import { kootaValueLabel, tithiKey } from '@/features/astrology/labels';
import {
  defaultMatchForm,
  matchFormSchema,
  partyFromInput,
  profilesFor,
  toParty,
} from '@/features/astrology/matchingSchema';
import {
  choghadiyaQuality,
  currentChain,
  currentChoghadiya,
  formatDegrees,
  horoscopePeriodStart,
  housesFrom,
  panchangResponseSchema,
  wallDate,
  wallTime,
  type ChoghadiyaPeriod,
  type DashaPeriod,
} from '@/features/astrology/types';
import type { BirthProfile } from '@/features/birth-profiles/api';
import { findSameBirth } from '@/features/birth-profiles/sameBirth';
import { addDays, todayIst } from '@/lib/dates';

describe('chart helpers', () => {
  it('places houses from the lagna and wraps the signs', () => {
    const houses = housesFrom('scorpio', [
      { planet: 'moon', sign: 'scorpio' },
      { planet: 'sun', sign: 'aries' },
    ]);
    expect(houses[0]).toEqual({ house: 1, sign: 'scorpio', signNumber: 8, planets: ['moon'] });
    expect(houses[5]).toMatchObject({ house: 6, sign: 'aries', signNumber: 1, planets: ['sun'] });
    expect(houses[11]).toMatchObject({ house: 12, sign: 'libra', signNumber: 7 });
  });

  it('finds the running dasha chain', () => {
    const period = (
      lord: DashaPeriod['lord'],
      start: string,
      end: string,
      sub: DashaPeriod[] = [],
    ) => ({
      lord,
      level: 1,
      start,
      end,
      subPeriods: sub,
    });
    const dasha = [
      period('venus', '2000-01-01T00:00:00+05:30', '2020-01-01T00:00:00+05:30'),
      period('sun', '2020-01-01T00:00:00+05:30', '2026-01-01T00:00:00+05:30', [
        period('sun', '2020-01-01T00:00:00+05:30', '2020-04-19T00:00:00+05:30'),
        period('moon', '2020-04-19T00:00:00+05:30', '2020-10-19T00:00:00+05:30'),
      ]),
    ];
    expect(currentChain(dasha, new Date('2020-06-01T00:00:00Z')).map((p) => p.lord)).toEqual([
      'sun',
      'moon',
    ]);
    expect(currentChain(dasha, new Date('2030-01-01T00:00:00Z'))).toEqual([]);
  });

  it('formats degrees and minutes', () => {
    expect(formatDegrees(12.5)).toBe('12°30′');
    expect(formatDegrees(3.9999)).toBe('4°00′');
  });

  it('keeps the place time of API date-times', () => {
    expect(wallTime('2026-12-02T12:13:00-05:00')).toBe('12:13');
    expect(wallDate('2026-12-03T00:41:00+05:30')).toBe('2026-12-03');
  });
});

describe('labels', () => {
  it('names tithis in both pakshas', () => {
    expect(tithiKey(1)).toBe('t1');
    expect(tithiKey(15)).toBe('purnima');
    expect(tithiKey(16)).toBe('t1');
    expect(tithiKey(24)).toBe('t9');
    expect(tithiKey(30)).toBe('amavasya');
  });

  it('translates koota values by koota and passes unknown ones through', () => {
    const t = ((key: string) => `[${key}]`) as unknown as TFunction;
    expect(kootaValueLabel(t, 'yoni', 'horse')).toBe('[astro.yoniValue.horse]');
    expect(kootaValueLabel(t, 'grahaMaitri', 'jupiter')).toBe('[astro.planet.jupiter]');
    expect(kootaValueLabel(t, 'bhakoot', 'leo')).toBe('[astro.sign.leo]');
    expect(kootaValueLabel(t, 'gana', 'unknown')).toBe('unknown');
  });
});

describe('API shapes', () => {
  it('parses a Panchang response with no Abhijit (Wednesday)', () => {
    const window = { start: '2026-12-02T12:13:00+05:30', end: '2026-12-02T13:33:00+05:30' };
    const parsed = panchangResponseSchema.parse({
      panchang: {
        date: '2026-12-02',
        latitude: 25.1,
        longitude: 76.5,
        timeZoneId: 'Asia/Kolkata',
        sunrise: '2026-12-02T06:53:00+05:30',
        sunset: '2026-12-02T17:34:00+05:30',
        vara: 'wednesday',
        tithi: { number: 24, paksha: 'krishna', endsAt: '2026-12-02T22:51:00+05:30' },
        paksha: 'krishna',
        nakshatra: { nakshatra: 'purvaPhalguni', pada: 4, endsAt: null },
        yoga: 'vishkambha',
        karana: 'taitila',
        lunarMonth: 'kartika',
        isAdhikaMonth: false,
        rahuKaal: window,
        yamaganda: window,
        gulika: window,
        abhijit: null,
      },
      provider: 'VedAstro',
      settings: {},
    });
    expect(parsed.panchang.abhijit).toBeNull();
    // Cached by an older API: no Choghadiya, so the home card hides it.
    expect(parsed.panchang.choghadiya).toEqual([]);
  });
});

describe('Choghadiya', () => {
  const period = (
    name: ChoghadiyaPeriod['name'],
    start: string,
    end: string,
    isNight = false,
  ): ChoghadiyaPeriod => ({
    name,
    start: `${start}+05:30`,
    end: `${end}+05:30`,
    isNight,
  });
  const at = (iso: string) => Date.parse(`${iso}+05:30`);
  const wednesday = [
    period('labh', '2026-12-02T06:53:00', '2026-12-02T08:13:00'),
    period('amrit', '2026-12-02T08:13:00', '2026-12-02T09:33:00'),
    period('udveg', '2026-12-02T17:34:00', '2026-12-02T19:14:00', true),
  ];
  const tuesdayNight = [period('kaal', '2026-12-02T05:13:00', '2026-12-02T06:53:00', true)];

  it('finds the running one and the next', () => {
    const found = currentChoghadiya(wednesday, at('2026-12-02T08:30:00'));
    expect(found?.current.name).toBe('amrit');
    expect(found?.next?.name).toBe('udveg');
  });

  it('switches at the boundary minute', () => {
    expect(currentChoghadiya(wednesday, at('2026-12-02T08:13:00'))?.current.name).toBe('amrit');
  });

  it("uses yesterday's night before sunrise", () => {
    const found = currentChoghadiya(wednesday, at('2026-12-02T06:00:00'), tuesdayNight);
    expect(found?.current.name).toBe('kaal');
    expect(found?.next?.name).toBe('labh');
    expect(currentChoghadiya(wednesday, at('2026-12-02T06:00:00'))).toBeNull();
  });

  it('classifies each as auspicious, neutral or inauspicious', () => {
    expect(['amrit', 'shubh', 'labh'].map((n) => choghadiyaQuality(n as 'amrit'))).toEqual([
      'good',
      'good',
      'good',
    ]);
    expect(choghadiyaQuality('char')).toBe('neutral');
    expect(['udveg', 'kaal', 'rog'].map((n) => choghadiyaQuality(n as 'rog'))).toEqual([
      'bad',
      'bad',
      'bad',
    ]);
  });
});

const profile = (id: string, gender: BirthProfile['gender']): BirthProfile => ({
  id,
  label: 'Self',
  name: id,
  gender,
  birthDate: '1990-01-01',
  birthTime: '10:00:00',
  timeUnknown: false,
  placeName: 'Delhi',
  latitude: 28.6,
  longitude: 77.2,
  timeZoneId: 'Asia/Kolkata',
  isPrimary: gender === 'male',
});

describe('saved Kundli lookup', () => {
  const saved = [profile('Akarsh Sharma', 'male')];
  const same = {
    name: '  akarsh   SHARMA ',
    birthDate: '1990-01-01',
    birthTime: '10:00',
    timeUnknown: false,
    latitude: 28.6004,
    longitude: 77.2,
  };

  it('finds the same person whatever the case, spacing, label or seconds', () => {
    expect(findSameBirth(saved, same)?.id).toBe('Akarsh Sharma');
  });

  it('treats a different time, date or place as another person', () => {
    expect(findSameBirth(saved, { ...same, birthTime: '10:01' })).toBeUndefined();
    expect(findSameBirth(saved, { ...same, birthDate: '1990-01-02' })).toBeUndefined();
    expect(findSameBirth(saved, { ...same, latitude: 28.7 })).toBeUndefined();
    expect(findSameBirth(saved, { ...same, timeUnknown: true, birthTime: null })).toBeUndefined();
  });
});

describe('matching form', () => {
  it('starts with saved male and female profiles', () => {
    const form = defaultMatchForm([profile('a', 'male'), profile('b', 'female')]);
    expect(form.boy).toMatchObject({ mode: 'saved', profileId: 'a' });
    expect(form.girl).toMatchObject({ mode: 'saved', profileId: 'b' });
  });

  it('offers only male profiles for the boy and female ones for the girl', () => {
    const all = [
      profile('a', 'female'),
      profile('b', 'male'),
      profile('c', 'other'),
      profile('d', 'male'),
    ];
    expect(profilesFor('boy', all).map((p) => p.id)).toEqual(['b', 'd']);
    expect(profilesFor('girl', all).map((p) => p.id)).toEqual(['a']);
    expect(defaultMatchForm(all).boy).toMatchObject({ mode: 'saved', profileId: 'b' });
  });

  it('fills the edit form from a saved match, picking the saved profile when it is one', () => {
    const input = {
      name: 'b',
      gender: 'male' as const,
      birthDate: '1990-01-01',
      birthTime: '10:00:00',
      placeName: 'Delhi',
      latitude: 28.6,
      longitude: 77.2,
      timeZoneId: 'Asia/Kolkata',
    };
    const profiles = [profile('b', 'male')];
    expect(partyFromInput('boy', input, profiles)).toMatchObject({ mode: 'saved', profileId: 'b' });
    const typed = partyFromInput('boy', { ...input, name: 'Ravi', birthTime: null }, profiles);
    expect(typed).toMatchObject({ mode: 'new', name: 'Ravi', timeUnknown: true });
    expect(typed.place).toEqual({
      placeName: 'Delhi',
      latitude: 28.6,
      longitude: 77.2,
      timeZoneId: 'Asia/Kolkata',
    });
    // A male profile is never picked for the girl's side.
    expect(partyFromInput('girl', input, profiles).mode).toBe('new');
  });

  it('asks for details when there is no saved profile of that gender', () => {
    const form = defaultMatchForm([profile('a', 'male')]);
    expect(form.girl).toMatchObject({ mode: 'new', profileId: null });
    const result = matchFormSchema.safeParse(form);
    expect(result.success).toBe(false);
    const paths = result.error?.issues.map((i) => i.path.join('.'));
    expect(paths).toEqual(
      expect.arrayContaining(['girl.name', 'girl.birthDate', 'girl.birthTime', 'girl.place']),
    );
  });

  it('rejects the same profile on both sides', () => {
    const form = defaultMatchForm([profile('a', 'male')]);
    form.girl = { ...form.boy };
    const result = matchFormSchema.safeParse(form);
    expect(result.error?.issues[0]?.message).toBe('validation.sameProfile');
  });

  it('builds the request party', () => {
    expect(toParty({ ...defaultMatchForm([profile('a', 'male')]).boy }, 'male')).toEqual({
      birthProfileId: 'a',
    });
    expect(
      toParty(
        {
          mode: 'new',
          save: false,
          profileId: null,
          name: ' Asha ',
          birthDate: '1995-05-05',
          birthTime: '07:30:00',
          timeUnknown: true,
          place: { placeName: 'Pune', latitude: 18.5, longitude: 73.8, timeZoneId: 'Asia/Kolkata' },
        },
        'female',
      ),
    ).toEqual({
      details: {
        name: 'Asha',
        gender: 'female',
        birthDate: '1995-05-05',
        birthTime: null,
        timeUnknown: true,
        placeName: 'Pune',
        latitude: 18.5,
        longitude: 73.8,
        timeZoneId: 'Asia/Kolkata',
      },
    });
  });
});

describe('dates', () => {
  it('uses the IST date for horoscopes', () => {
    expect(todayIst(new Date('2026-12-01T19:00:00Z'))).toBe('2026-12-02');
    expect(todayIst(new Date('2026-12-01T18:00:00Z'))).toBe('2026-12-01');
  });

  it('adds calendar days across month ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('Panchang at birth', () => {
  const window = { start: '2026-12-02T12:13:00+05:30', end: '2026-12-02T13:33:00+05:30' };
  const day = panchangResponseSchema.parse({
    panchang: {
      date: '2026-12-02',
      latitude: 25.1,
      longitude: 76.5,
      timeZoneId: 'Asia/Kolkata',
      sunrise: '2026-12-02T06:53:00+05:30',
      sunset: '2026-12-02T17:34:00+05:30',
      vara: 'wednesday',
      tithi: { number: 24, paksha: 'krishna', endsAt: '2026-12-02T22:51:00+05:30' },
      paksha: 'krishna',
      nakshatra: { nakshatra: 'purvaPhalguni', pada: 4, endsAt: null },
      yoga: 'vishkambha',
      karana: 'taitila',
      lunarMonth: 'kartika',
      isAdhikaMonth: false,
      rahuKaal: window,
      yamaganda: window,
      gulika: window,
      abhijit: null,
    },
    provider: 'VedAstro',
    settings: {},
  }).panchang;
  const birth = (birthTime: string | null) => ({
    name: 'A',
    gender: 'male' as const,
    birthDate: '2026-12-02',
    birthTime,
    placeName: 'Baran',
    latitude: 25.1,
    longitude: 76.5,
    timeZoneId: 'Asia/Kolkata',
  });

  it('uses the day before for a birth before sunrise', () => {
    expect(panchangDate(birth('05:10:00'), day)).toBe('2026-12-01');
    expect(panchangDate(birth('06:53:00'), day)).toBe('2026-12-02');
    expect(panchangDate(birth(null), day)).toBe('2026-12-02');
    expect(panchangDate(birth('05:10:00'), undefined)).toBe('2026-12-02');
  });

  it('moves to the next tithi once the sunrise tithi ends', () => {
    expect(tithiAtBirth(birth('20:00:00'), day)).toBe(24);
    expect(tithiAtBirth(birth('22:51:00'), day)).toBe(25);
    expect(tithiAtBirth(birth(null), day)).toBe(24);
    expect(tithiAtBirth(birth('23:00:00'), { ...day, tithi: { ...day.tithi, number: 30 } })).toBe(
      1,
    );
  });
});

describe('horoscope periods', () => {
  it('dates monthly horoscopes on the 1st and yearly ones on 1 January', () => {
    expect(horoscopePeriodStart('daily', '2026-12-08')).toBe('2026-12-08');
    expect(horoscopePeriodStart('monthly', '2026-12-08')).toBe('2026-12-01');
    expect(horoscopePeriodStart('yearly', '2026-12-08')).toBe('2026-01-01');
  });
});
