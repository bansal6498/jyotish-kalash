import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api';
import { formatLocalDateLong } from '@/lib/format';
import { queryString, type PagedResult } from '@/lib/paged';
import { ZODIAC_SIGNS, type ZodiacSign } from '@/features/kundli/types';

/** needsReview: written by the server's generator and waiting for a person. */
export type HoroscopeStatus = 'draft' | 'published' | 'needsReview';

export const HOROSCOPE_PERIODS = ['daily', 'monthly', 'yearly'] as const;
export type HoroscopePeriod = (typeof HOROSCOPE_PERIODS)[number];

export function isHoroscopePeriod(value: unknown): value is HoroscopePeriod {
  return typeof value === 'string' && (HOROSCOPE_PERIODS as readonly string[]).includes(value);
}

/** First day of the period containing "YYYY-MM-DD": the day, the 1st of the month, or 1 January. */
export function periodStart(period: HoroscopePeriod, date: string): string {
  if (period === 'monthly') return `${date.slice(0, 7)}-01`;
  if (period === 'yearly') return `${date.slice(0, 4)}-01-01`;
  return date;
}

/** Start of the period `count` periods after the one containing `date`. */
export function shiftPeriod(period: HoroscopePeriod, date: string, count: number): string {
  const [y = 1970, m = 1, d = 1] = periodStart(period, date).split('-').map(Number);
  const next =
    period === 'yearly'
      ? new Date(Date.UTC(y + count, 0, 1))
      : period === 'monthly'
        ? new Date(Date.UTC(y, m - 1 + count, 1))
        : new Date(Date.UTC(y, m - 1, d + count));
  return next.toISOString().slice(0, 10);
}

/** A date the period's text calls out. */
export interface HoroscopeKeyDate {
  date: string;
  note: string;
}

/** A horoscope split into sections, in one language (written by the server's generator, or edited here). */
export interface HoroscopeContent {
  overview: string;
  love: string;
  career: string;
  money: string;
  health: string;
  /** Daily and monthly. */
  luckyNumber?: number | null;
  luckyColour?: string | null;
  /** 1–5; daily and monthly. */
  rating?: number | null;
  remedy: string;
  /** Monthly and yearly. */
  keyDates?: HoroscopeKeyDate[] | null;
  /** Yearly: four, January–March first. */
  quarterHighlights?: string[] | null;
}

/** Prose sections in display order. */
export const CONTENT_TEXT_SECTIONS = [
  'overview',
  'love',
  'career',
  'money',
  'health',
  'remedy',
] as const;
export type ContentTextSection = (typeof CONTENT_TEXT_SECTIONS)[number];

/** manual: typed or approved here; generated: written by the server and not edited since. */
export type HoroscopeSource = 'manual' | 'generated';

export interface AdminHoroscope {
  sign: ZodiacSign;
  textEn: string;
  textHi: string;
  status: HoroscopeStatus;
  publishedAt: string | null;
  updatedAt: string | null;
  source?: HoroscopeSource;
  contentEn?: HoroscopeContent | null;
  contentHi?: HoroscopeContent | null;
  /** Generated and waiting for review: checks the text still fails, e.g. "en length/love: …". */
  issues?: string[] | null;
  /** Generated: the text service that wrote it, e.g. "chat-completions:gemini-3.5-flash-lite" or "offline". */
  generator?: string | null;
  /** Template text from the offline writer, not AI text: the server refuses to publish it until it is edited. */
  isTemplate?: boolean;
}

export interface AdminHoroscopeDay {
  date: string;
  signs: AdminHoroscope[];
}

export interface AdminHoroscopeDaySummary {
  date: string;
  complete: number;
  published: number;
  publishAt: string | null;
  /** Generated signs waiting for review. */
  needsReview?: number;
}

/** Calendar state of a day; `now` is passed in so render stays pure. */
export type DayStatus = 'live' | 'scheduled' | 'review' | 'draft' | 'empty';

export function dayStatus(day: AdminHoroscopeDaySummary, now: number): DayStatus {
  if (day.published > 0 && day.publishAt) {
    return Date.parse(day.publishAt) <= now ? 'live' : 'scheduled';
  }
  if ((day.needsReview ?? 0) > 0) return 'review';
  return day.complete > 0 ? 'draft' : 'empty';
}

/** One generated horoscope waiting for review. */
export interface AdminHoroscopeReviewItem {
  period: HoroscopePeriod;
  date: string;
  sign: ZodiacSign;
  generatedAt: string | null;
  issues: string[];
}

/** Days (months, years) with signs waiting for review, oldest first, with how many each. */
export function reviewDates(items: AdminHoroscopeReviewItem[]): { date: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.date, (counts.get(item.date) ?? 0) + 1);
  return [...counts].map(([date, count]) => ({ date, count }));
}

export const HOROSCOPE_MAX_LENGTH = 4000;
export { ZODIAC_SIGNS };

export const horoscopeKeys = {
  all: ['horoscopes'] as const,
  range: (period: HoroscopePeriod, from: string, to: string) =>
    ['horoscopes', 'range', period, from, to] as const,
  day: (period: HoroscopePeriod, date: string) => ['horoscopes', 'day', period, date] as const,
  review: (period: HoroscopePeriod) => ['horoscopes', 'review', period] as const,
};

/** Review queue of one period (the first 100 signs; a few days' worth). */
export function useHoroscopeReview(period: HoroscopePeriod) {
  return useQuery({
    queryKey: horoscopeKeys.review(period),
    queryFn: ({ signal }) =>
      apiRequest<PagedResult<AdminHoroscopeReviewItem>>(
        `/admin/horoscopes/review${queryString({ period, page: 1, pageSize: 100 })}`,
        { signal },
      ),
  });
}

/** `?period=` for every admin horoscope call (the API defaults to daily). */
const periodQuery = (period: HoroscopePeriod) => queryString({ period });

export function useHoroscopeRange(period: HoroscopePeriod, from: string, to: string) {
  return useQuery({
    queryKey: horoscopeKeys.range(period, from, to),
    queryFn: ({ signal }) =>
      apiRequest<AdminHoroscopeDaySummary[]>(
        `/admin/horoscopes${queryString({ period, from, to })}`,
        { signal },
      ),
  });
}

export function useHoroscopeDay(period: HoroscopePeriod, date: string) {
  return useQuery({
    queryKey: horoscopeKeys.day(period, date),
    queryFn: ({ signal }) =>
      apiRequest<AdminHoroscopeDay>(`/admin/horoscopes/${date}${periodQuery(period)}`, { signal }),
  });
}

/** Mutations on a day (month, year): each returns fresh data and refreshes the calendar. */
export function useHoroscopeDayActions(period: HoroscopePeriod, date: string) {
  const queryClient = useQueryClient();
  const q = periodQuery(period);
  const key = horoscopeKeys.day(period, date);
  const refreshLists = () => {
    void queryClient.invalidateQueries({ queryKey: ['horoscopes', 'range'] });
    void queryClient.invalidateQueries({ queryKey: ['horoscopes', 'review'] });
  };
  const setDay = (day: AdminHoroscopeDay) => {
    queryClient.setQueryData(key, day);
    refreshLists();
  };
  const setSign = (saved: AdminHoroscope) => {
    queryClient.setQueryData<AdminHoroscopeDay>(key, (day) =>
      day ? { ...day, signs: day.signs.map((s) => (s.sign === saved.sign ? saved : s)) } : day,
    );
    refreshLists();
  };

  const save = useMutation({
    mutationFn: (input: { sign: ZodiacSign; textEn: string; textHi: string }) =>
      apiRequest<AdminHoroscope>(`/admin/horoscopes/${date}/${input.sign}${q}`, {
        method: 'PUT',
        body: { textEn: input.textEn, textHi: input.textHi },
      }),
    onSuccess: setSign,
  });

  /** Saves edited sections in both languages; the sign becomes manual (the generator leaves it alone). */
  const saveContent = useMutation({
    mutationFn: (input: {
      sign: ZodiacSign;
      contentEn: HoroscopeContent;
      contentHi: HoroscopeContent;
    }) =>
      apiRequest<AdminHoroscope>(`/admin/horoscopes/${date}/${input.sign}/content${q}`, {
        method: 'PUT',
        body: { contentEn: input.contentEn, contentHi: input.contentHi, publish: false },
      }),
    onSuccess: setSign,
  });

  /** Writes the sign again from the sky data (both languages); it then waits for review. */
  const regenerate = useMutation({
    mutationFn: (sign: ZodiacSign) =>
      apiRequest<AdminHoroscope>(`/admin/horoscopes/${date}/${sign}/regenerate${q}`, {
        method: 'POST',
      }),
    onSuccess: setSign,
  });

  const copyPrevious = useMutation({
    mutationFn: () =>
      apiRequest<AdminHoroscopeDay>(`/admin/horoscopes/${date}/copy-previous${q}`, {
        method: 'POST',
      }),
    onSuccess: setDay,
  });

  const publish = useMutation({
    mutationFn: (publishAt: string | null) =>
      apiRequest<AdminHoroscopeDay>(`/admin/horoscopes/${date}/publish${q}`, {
        method: 'POST',
        body: { publishAt },
      }),
    onSuccess: setDay,
  });

  const unpublish = useMutation({
    mutationFn: () =>
      apiRequest<AdminHoroscopeDay>(`/admin/horoscopes/${date}/unpublish${q}`, { method: 'POST' }),
    onSuccess: setDay,
  });

  return { save, saveContent, regenerate, copyPrevious, publish, unpublish };
}

/** Editor page of one day, month or year. */
export function horoscopeEditorPath(period: HoroscopePeriod, date: string): string {
  return `/horoscopes/${periodStart(period, date)}${period === 'daily' ? '' : `?period=${period}`}`;
}

/** "Wed, 2 Dec 2026", "December 2026" or "2026". */
export function formatPeriod(period: HoroscopePeriod, date: string, locale: string): string {
  if (period === 'daily') return formatLocalDateLong(date);
  const [y = 1970, m = 1] = date.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, {
    ...(period === 'monthly' ? { month: 'long' } : {}),
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, 1)));
}
