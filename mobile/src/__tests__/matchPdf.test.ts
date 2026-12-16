import { createInstance, type TFunction } from 'i18next';
import { matchPdfFileName, matchPdfHtml } from '@/features/astrology/matching/matchPdf';
import { KOOTAS, type BirthInput, type MatchReport } from '@/features/astrology/types';
import en from '@/i18n/locales/en.json';
import hi from '@/i18n/locales/hi.json';

jest.mock('@/features/astrology/api', () => ({}));

const birth = (name: string): BirthInput => ({
  name,
  gender: 'male',
  birthDate: '1990-05-01',
  birthTime: '10:30:00',
  placeName: 'Delhi',
  latitude: 28.61,
  longitude: 77.2,
  timeZoneId: 'Asia/Kolkata',
});

const person = (name: string) => ({
  name,
  moonSign: 'cancer' as const,
  nakshatra: 'pushya' as const,
  pada: 2,
  manglik: { isManglik: false, isAnshik: false } as never,
});

const report: MatchReport = {
  id: '1',
  boy: birth('Ravi'),
  girl: birth('Sita'),
  createdAt: '2026-12-10T08:00:00Z',
  result: {
    boy: person('Ravi'),
    girl: person('Sita'),
    kootas: KOOTAS.map((koota) => ({ koota, obtained: 1, max: 2, boyValue: 'x', girlValue: 'y' })),
    total: 8,
    max: 36,
    nadiDosha: false,
    bhakootDosha: false,
    manglikMismatch: false,
    verdict: 'average',
    cancellations: [],
    nadiDoshaActive: false,
    bhakootDoshaActive: false,
  },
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

describe('matchPdfHtml', () => {
  it.each(['en', 'hi'] as const)('puts Ashtakoota before Birth details (%s)', async (language) => {
    const t = await tFor(language);
    const html = matchPdfHtml({ report, charts: null, t, language });
    const headings = [...html.matchAll(/<h2>(.*?)<\/h2>/g)].map((m) => m[1]);
    expect(headings).toEqual([t('matching.kootaTable'), t('matching.birthDetails')]);
    expect(html).toContain('Ravi');
  });

  it('omits the sections that need birth details for old cached matches', async () => {
    const t = await tFor('en');
    const old = { ...report, boy: undefined, girl: undefined } as unknown as MatchReport;
    const html = matchPdfHtml({ report: old, charts: null, t, language: 'en' });
    expect([...html.matchAll(/<h2>(.*?)<\/h2>/g)]).toHaveLength(1);
  });
});

describe('matchPdfFileName', () => {
  it('joins both names', () => {
    expect(matchPdfFileName('Ravi Sharma', 'Sita')).toBe('Match-Ravi-Sharma-Sita.pdf');
  });
});
