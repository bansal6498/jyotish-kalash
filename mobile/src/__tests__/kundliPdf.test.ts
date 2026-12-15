import { writeFileSync } from 'node:fs';
import { createInstance, type TFunction } from 'i18next';
import { avakahada } from '@/features/astrology/avakahada';
import { kundliPdfHtml, pdfFileName } from '@/features/astrology/kundliPdf';
import {
  NAKSHATRAS,
  ZODIAC_SIGNS,
  type BirthInput,
  type ChartResult,
  type KundliResponse,
  type Nakshatra,
  type Panchang,
  type ZodiacSign,
} from '@/features/astrology/types';
import en from '@/i18n/locales/en.json';
import hi from '@/i18n/locales/hi.json';

/** A chart with the Moon at `sign` `degree`° in `nakshatra` `pada`. */
function chartWith(
  sign: ZodiacSign,
  nakshatra: Nakshatra,
  pada: number,
  { degree = 10, lagna = 'leo' as ZodiacSign, moonHouse = 10, timeUnknown = false } = {},
): ChartResult {
  const planet = (p: ChartResult['planets'][number]['planet'], s: ZodiacSign, house: number) => ({
    planet: p,
    sign: s,
    degreeInSign: p === 'moon' ? degree : 12.5,
    longitude: ZODIAC_SIGNS.indexOf(s) * 30 + 12.5,
    house,
    nakshatra: p === 'moon' ? nakshatra : ('magha' as const),
    pada: p === 'moon' ? pada : 1,
    nakshatraLord: 'ketu' as const,
    isRetrograde: p === 'saturn',
    isCombust: false,
    dignity: 'neutral' as const,
  });
  const planets = [
    planet('sun', lagna, 1),
    planet('moon', sign, moonHouse),
    planet('mars', 'aries', 9),
    planet('mercury', lagna, 1),
    planet('jupiter', 'sagittarius', 5),
    planet('venus', 'virgo', 2),
    planet('saturn', 'capricorn', 6),
    planet('rahu', 'gemini', 11),
    planet('ketu', 'sagittarius', 5),
  ];
  const placements = planets.map((p) => ({ planet: p.planet, sign: p.sign }));
  const period = (lord: 'venus' | 'sun' | 'moon', start: string, end: string) => ({
    lord,
    level: 1,
    start,
    end,
    subPeriods: [
      { lord, level: 2, start, end: `${start.slice(0, 4)}-06-01T00:00:00+05:30`, subPeriods: [] },
    ],
  });
  return {
    lagna: { sign: lagna, degreeInSign: 4.2, longitude: 124.2, nakshatra: 'magha', pada: 2 },
    moonSign: sign,
    moonNakshatra: nakshatra,
    moonPada: pada,
    timeUnknown,
    planets,
    vargas: [
      { varga: 'd1', lagna, planets: placements },
      { varga: 'd9', lagna: 'aries', planets: placements },
    ],
    dasha: [
      period('venus', '1990-01-01T00:00:00+05:30', '2010-01-01T00:00:00+05:30'),
      period('sun', '2010-01-01T00:00:00+05:30', '2016-01-01T00:00:00+05:30'),
      period('moon', '2016-01-01T00:00:00+05:30', '2026-01-01T00:00:00+05:30'),
    ],
    manglik: {
      isManglik: false,
      isAnshikMangal: false,
      fromLagna: false,
      fromMoon: false,
      marsHouseFromLagna: 9,
      marsHouseFromMoon: 12,
      providerScore: null,
    },
  };
}

describe('avakahada', () => {
  it('reads Rohini pada 2 in Taurus', () => {
    expect(avakahada(chartWith('taurus', 'rohini', 2, { lagna: 'leo', moonHouse: 10 }))).toEqual({
      varna: 'vaishya',
      vashya: 'chatushpada',
      yoni: 'serpent',
      gana: 'manushya',
      nadi: 'antya',
      signLord: 'venus',
      nakshatraLord: 'moon',
      lagnaLord: 'sun',
      tatva: 'earth',
      yunja: 'adya',
      paya: 'tamra',
      syllable: { en: 'Va', hi: 'वा' },
    });
  });

  it('reads Ashwini, Revati and Mula', () => {
    expect(avakahada(chartWith('aries', 'ashwini', 1))).toMatchObject({
      varna: 'kshatriya',
      yoni: 'horse',
      gana: 'deva',
      nadi: 'adi',
      nakshatraLord: 'ketu',
      tatva: 'fire',
      syllable: { en: 'Chu' },
    });
    expect(avakahada(chartWith('pisces', 'revati', 4))).toMatchObject({
      varna: 'brahmin',
      vashya: 'jalachara',
      yoni: 'elephant',
      nadi: 'antya',
      nakshatraLord: 'mercury',
      yunja: 'adya',
      syllable: { en: 'Chi', hi: 'ची' },
    });
    expect(avakahada(chartWith('sagittarius', 'mula', 1, { degree: 5 }))).toMatchObject({
      vashya: 'manava',
      gana: 'rakshasa',
      yunja: 'antya',
    });
    expect(avakahada(chartWith('sagittarius', 'uttaraAshadha', 1, { degree: 28 })).vashya).toBe(
      'chatushpada',
    );
  });

  it('gives every nakshatra a yunja and leaves out paya without a birth time', () => {
    const counts = { adya: 0, madhya: 0, antya: 0 };
    for (const n of NAKSHATRAS) counts[avakahada(chartWith('aries', n, 1)).yunja] += 1;
    expect(counts).toEqual({ adya: 6, madhya: 13, antya: 8 });
    expect(avakahada(chartWith('aries', 'ashwini', 1, { timeUnknown: true })).paya).toBeNull();
  });
});

describe('Kundli PDF', () => {
  const birth: BirthInput = {
    name: 'Ravi <Sharma>',
    gender: 'male',
    birthDate: '1996-08-14',
    birthTime: '05:20:00',
    placeName: 'Lucknow, Uttar Pradesh, India',
    latitude: 26.85,
    longitude: 80.95,
    timeZoneId: 'Asia/Kolkata',
  };
  const panchang: Panchang = {
    date: '1996-08-14',
    timeZoneId: 'Asia/Kolkata',
    sunrise: '1996-08-14T05:31:00+05:30',
    sunset: '1996-08-14T18:52:00+05:30',
    vara: 'wednesday',
    tithi: { number: 30, paksha: 'krishna', endsAt: '1996-08-14T20:10:00+05:30' },
    paksha: 'krishna',
    nakshatra: { nakshatra: 'pushya', pada: 3, endsAt: null },
    yoga: 'siddhi',
    karana: 'naga',
    lunarMonth: 'shravana',
    isAdhikaMonth: false,
    rahuKaal: { start: '1996-08-14T12:00:00+05:30', end: '1996-08-14T13:30:00+05:30' },
    yamaganda: { start: '1996-08-14T07:00:00+05:30', end: '1996-08-14T08:30:00+05:30' },
    gulika: { start: '1996-08-14T10:00:00+05:30', end: '1996-08-14T11:30:00+05:30' },
    abhijit: null,
    choghadiya: [],
  };
  const kundli: KundliResponse = {
    birthProfileId: null,
    name: 'Ravi <Sharma>',
    chart: chartWith('cancer', 'pushya', 3),
    calculatedAt: '2026-12-05T00:00:00Z',
    isStale: false,
  };

  async function tFor(language: 'en' | 'hi'): Promise<TFunction> {
    const i18n = createInstance();
    await i18n.init({
      lng: language,
      resources: { en: { translation: en }, hi: { translation: hi } },
      interpolation: { escapeValue: false },
    });
    return i18n.t;
  }

  it.each(['en', 'hi'] as const)('has every section in order (%s)', async (language) => {
    const t = await tFor(language);
    const html = kundliPdfHtml({
      kundli,
      birth,
      panchang,
      t,
      language,
      now: new Date('2020-06-01T00:00:00Z'),
    });
    if (process.env.KUNDLI_PDF_OUT)
      writeFileSync(`${process.env.KUNDLI_PDF_OUT}-${language}.html`, html);

    const headings = [...html.matchAll(/<h2>(.*?)<\/h2>/g)].map((m) => m[1]);
    const expected = [
      t('kundli.tabBirth'),
      t('kundliPdf.avakahada'),
      t('kundliPdf.charts'),
      t('kundli.planetsTitle'),
      t('kundliPdf.chandraCharts'),
      t('kundli.dashaTitle'),
    ];
    // Pratyantara section appears only when the running mahadasha has sub-sub-periods.
    if (html.includes(t('kundliPdf.pratyantarTitle'))) {
      expected.push(t('kundliPdf.pratyantarTitle'));
    }
    expect(headings).toEqual(expected);
    // No key leaks through untranslated, and user text is escaped.
    expect(html).not.toMatch(/kundliPdf\.|astro\.|kundli\./);
    expect(html).toContain('Ravi &lt;Sharma&gt;');
    expect(html).not.toContain('Ravi <Sharma>');
    // D1, D9, Chandra, and Navamsha-on-Chandra-page charts; plus the Panchang and the current mahadasha.
    expect(html.match(/<svg /g)).toHaveLength(4);
    expect(html).toContain(t('astro.yoga.siddhi'));
    expect(html).toContain(`class="now"`);
  });

  it('names the file after the person', () => {
    expect(pdfFileName('Ravi Kumar Sharma')).toBe('Kundli-Ravi-Kumar-Sharma.pdf');
    expect(pdfFileName('रवि शर्मा')).toBe('Kundli-रवि-शर्मा.pdf');
    expect(pdfFileName(' / ')).toBe('Kundli.pdf');
  });
});
