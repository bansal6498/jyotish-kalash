import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api';
import { queryString } from '@/lib/paged';
import { ZODIAC_SIGNS, type ZodiacSign } from '@/features/kundli/types';

export type HoroscopeStatus = 'draft' | 'published';

export interface AdminHoroscope {
  sign: ZodiacSign;
  textEn: string;
  textHi: string;
  status: HoroscopeStatus;
  publishedAt: string | null;
  updatedAt: string | null;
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
}

/** Calendar state of a day; `now` is passed in so render stays pure. */
export type DayStatus = 'live' | 'scheduled' | 'draft' | 'empty';

export function dayStatus(day: AdminHoroscopeDaySummary, now: number): DayStatus {
  if (day.published > 0 && day.publishAt) {
    return Date.parse(day.publishAt) <= now ? 'live' : 'scheduled';
  }
  return day.complete > 0 ? 'draft' : 'empty';
}

export const HOROSCOPE_MAX_LENGTH = 4000;
export { ZODIAC_SIGNS };

export const horoscopeKeys = {
  all: ['horoscopes'] as const,
  range: (from: string, to: string) => ['horoscopes', 'range', from, to] as const,
  day: (date: string) => ['horoscopes', 'day', date] as const,
};

export function useHoroscopeRange(from: string, to: string) {
  return useQuery({
    queryKey: horoscopeKeys.range(from, to),
    queryFn: ({ signal }) =>
      apiRequest<AdminHoroscopeDaySummary[]>(`/admin/horoscopes${queryString({ from, to })}`, {
        signal,
      }),
  });
}

export function useHoroscopeDay(date: string) {
  return useQuery({
    queryKey: horoscopeKeys.day(date),
    queryFn: ({ signal }) => apiRequest<AdminHoroscopeDay>(`/admin/horoscopes/${date}`, { signal }),
  });
}

/** Mutations on a day: each returns fresh data and refreshes the calendar. */
export function useHoroscopeDayActions(date: string) {
  const queryClient = useQueryClient();
  const setDay = (day: AdminHoroscopeDay) => {
    queryClient.setQueryData(horoscopeKeys.day(date), day);
    void queryClient.invalidateQueries({ queryKey: ['horoscopes', 'range'] });
  };

  const save = useMutation({
    mutationFn: (input: { sign: ZodiacSign; textEn: string; textHi: string }) =>
      apiRequest<AdminHoroscope>(`/admin/horoscopes/${date}/${input.sign}`, {
        method: 'PUT',
        body: { textEn: input.textEn, textHi: input.textHi },
      }),
    onSuccess: (saved) => {
      queryClient.setQueryData<AdminHoroscopeDay>(horoscopeKeys.day(date), (day) =>
        day ? { ...day, signs: day.signs.map((s) => (s.sign === saved.sign ? saved : s)) } : day,
      );
      void queryClient.invalidateQueries({ queryKey: ['horoscopes', 'range'] });
    },
  });

  const copyPrevious = useMutation({
    mutationFn: () =>
      apiRequest<AdminHoroscopeDay>(`/admin/horoscopes/${date}/copy-previous`, { method: 'POST' }),
    onSuccess: setDay,
  });

  const publish = useMutation({
    mutationFn: (publishAt: string | null) =>
      apiRequest<AdminHoroscopeDay>(`/admin/horoscopes/${date}/publish`, {
        method: 'POST',
        body: { publishAt },
      }),
    onSuccess: setDay,
  });

  const unpublish = useMutation({
    mutationFn: () =>
      apiRequest<AdminHoroscopeDay>(`/admin/horoscopes/${date}/unpublish`, { method: 'POST' }),
    onSuccess: setDay,
  });

  return { save, copyPrevious, publish, unpublish };
}
