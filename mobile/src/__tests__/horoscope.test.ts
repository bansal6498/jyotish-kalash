import {
  dailyHoroscopeSchema,
  horoscopeFor,
  horoscopePeriodStart,
} from '@/features/astrology/types';

const content = {
  overview: 'A steady day.',
  love: 'Speak gently.',
  career: 'Finish pending work.',
  money: 'Avoid lending.',
  health: 'Drink water.',
  luckyNumber: 1,
  luckyColour: 'Orange',
  rating: 4,
  remedy: 'Offer water to the Sun.',
  keyDates: null,
  quarterHighlights: null,
};

describe('horoscope schema', () => {
  it('accepts the older shape without sections', () => {
    const parsed = dailyHoroscopeSchema.parse({
      date: '2026-12-10',
      sign: 'leo',
      available: true,
      textEn: 'Good day.',
      textHi: 'शुभ दिन।',
      publishedAt: '2026-12-10T00:30:00+00:00',
    });
    expect(horoscopeFor(parsed, 'hi')).toEqual({ text: 'शुभ दिन।', content: null });
  });

  it('reads sections and falls back to the other language', () => {
    const parsed = dailyHoroscopeSchema.parse({
      date: '2027-01-01',
      sign: 'leo',
      available: true,
      textEn: 'A steady day.',
      textHi: '',
      contentEn: { ...content, keyDates: [{ date: '2027-01-14', note: 'Sankranti' }] },
      contentHi: null,
    });
    const { text, content: sections } = horoscopeFor(parsed, 'hi');
    expect(text).toBe('A steady day.');
    expect(sections?.keyDates?.[0]?.note).toBe('Sankranti');
  });

  it('rejects a rating outside 1–5', () => {
    const result = dailyHoroscopeSchema.safeParse({
      date: '2026-12-10',
      sign: 'leo',
      available: true,
      textEn: null,
      textHi: null,
      contentEn: { ...content, rating: 9 },
    });
    expect(result.success).toBe(false);
  });

  it('normalises dates to the period start', () => {
    expect(horoscopePeriodStart('monthly', '2027-01-15')).toBe('2027-01-01');
    expect(horoscopePeriodStart('yearly', '2027-05-09')).toBe('2027-01-01');
  });
});
