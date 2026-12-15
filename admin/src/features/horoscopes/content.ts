import type { HoroscopeContent } from '@/features/horoscopes/api';

/** One sign's sections in both languages. */
export interface ContentPair {
  en: HoroscopeContent;
  hi: HoroscopeContent;
}

export type ContentLanguage = keyof ContentPair;

export const CONTENT_LANGUAGES: ContentLanguage[] = ['en', 'hi'];

/** Problems that stop a save: the overview is required and every key date and quarter needs text. */
export function contentProblems(value: ContentPair): boolean {
  return CONTENT_LANGUAGES.some((l) => {
    const c = value[l];
    return (
      !c.overview.trim() ||
      (c.keyDates ?? []).some((k) => !k.note.trim()) ||
      (c.quarterHighlights ?? []).some((q) => !q.trim()) ||
      (c.rating != null && (c.rating < 1 || c.rating > 5)) ||
      (c.luckyNumber != null && (c.luckyNumber < 1 || c.luckyNumber > 99))
    );
  });
}

/** "en repetition/love: Repeats…" → language, section key (when it is one) and message, for display. */
export function parseIssue(issue: string): {
  language: ContentLanguage | null;
  section: string | null;
  message: string;
} {
  const match = /^(en|hi) [\w-]+\/([\w[\]]+): (.*)$/s.exec(issue);
  if (!match) return { language: null, section: null, message: issue };
  const [, language = '', section = '', message = ''] = match;
  const key = section.replace(/\[\d+\]$/, '');
  return {
    language: language === 'hi' ? 'hi' : 'en',
    section: ISSUE_SECTIONS.has(key) ? key : null,
    message,
  };
}

const ISSUE_SECTIONS = new Set([
  'overview',
  'love',
  'career',
  'money',
  'health',
  'remedy',
  'luckyNumber',
  'luckyColour',
  'rating',
  'keyDates',
  'quarterHighlights',
]);
