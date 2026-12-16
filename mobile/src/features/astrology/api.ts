import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  dailyHoroscopeSchema,
  horoscopePeriodStart,
  kundliResponseSchema,
  matchListItemSchema,
  matchReportSchema,
  panchangResponseSchema,
  transitTableResponseSchema,
  type BirthDetailsRequest,
  type BirthInput,
  type HoroscopePeriod,
  type KundliResponse,
  type MatchRequest,
  type MatchReport,
  type ZodiacSign,
} from '@/features/astrology/types';
import { apiRequest } from '@/lib/api';
import { useSignedIn } from '@/stores/session';

export const astrologyKeys = {
  kundli: (profileId: string) => ['kundli', profileId] as const,
  /** The last unsaved Kundli (memory only, never persisted). */
  kundliPreview: ['kundli-preview'] as const,
  /** The last unsaved match (guests; memory only, never persisted). */
  matchPreview: ['match-preview'] as const,
  matches: ['matching'] as const,
  match: (id: string) => ['matching', id] as const,
  panchang: (date: string, lat: number, long: number, tz: string) =>
    ['panchang', date, lat.toFixed(2), long.toFixed(2), tz] as const,
  horoscopes: (period: HoroscopePeriod, date: string) => ['horoscopes', period, date] as const,
  saturnTable: ['transits', 'saturn'] as const,
};

const HOUR_MS = 60 * 60 * 1000;

/** Kundli for a saved birth profile. The server caches it; we keep it offline too. */
/**
 * Saturn's sign changes and stations (1900–2200). Rebuilt on the server only when the ayanamsa or
 * range changes, so it is fetched about once a week and kept on the device.
 */
export function useSaturnTable() {
  return useQuery({
    queryKey: astrologyKeys.saturnTable,
    queryFn: ({ signal }) =>
      apiRequest('/transits/saturn', transitTableResponseSchema, { signal, auth: 'optional' }),
    staleTime: 7 * 24 * HOUR_MS,
    meta: { persist: true },
  });
}

export function useKundli(profileId: string | undefined) {
  return useQuery({
    queryKey: astrologyKeys.kundli(profileId ?? ''),
    queryFn: ({ signal }) =>
      apiRequest(`/me/birth-profiles/${profileId ?? ''}/kundli`, kundliResponseSchema, { signal }),
    enabled: profileId !== undefined,
    // A chart only changes when the birth details change (the profile screens invalidate it).
    staleTime: 24 * HOUR_MS,
    meta: { persist: true },
  });
}

/** Route id of the unsaved Kundli screen (/kundli/preview). */
export const KUNDLI_PREVIEW_ID = 'preview';

/** An unsaved Kundli with the birth details it was calculated from (the API doesn't echo them). */
export type KundliPreview = KundliResponse & { birth: BirthInput };

/** Kundli for someone not saved; the result is kept in memory for the view screen. */
export function useKundliPreview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (details: BirthDetailsRequest) =>
      apiRequest('/kundli/preview', kundliResponseSchema, {
        method: 'POST',
        body: details,
        auth: 'optional', // open to guests
      }),
    onSuccess: (kundli, details) =>
      queryClient.setQueryData<KundliPreview>(astrologyKeys.kundliPreview, {
        ...kundli,
        birth: { ...details, birthTime: details.timeUnknown ? null : details.birthTime },
      }),
  });
}

/** The unsaved Kundli shown after "Show Kundli" with Save unticked. */
export function useLastKundliPreview() {
  return useQuery({
    queryKey: astrologyKeys.kundliPreview,
    queryFn: (): KundliPreview | null => null, // only ever filled by useKundliPreview
    enabled: false,
    staleTime: Infinity,
  });
}

/** Chart of one side of a match, calculated from the birth details the match was made with. */
export function birthChartQuery(birth: BirthInput) {
  return queryOptions({
    queryKey: ['birth-chart', birth] as const,
    queryFn: ({ signal }) =>
      apiRequest('/kundli/preview', kundliResponseSchema, {
        method: 'POST',
        body: {
          name: birth.name,
          gender: birth.gender,
          birthDate: birth.birthDate,
          birthTime: birth.birthTime,
          timeUnknown: birth.birthTime === null,
          placeName: birth.placeName,
          latitude: birth.latitude,
          longitude: birth.longitude,
          timeZoneId: birth.timeZoneId,
        } satisfies BirthDetailsRequest,
        auth: 'optional',
        signal,
      }),
    // A chart only changes with its birth details, which are the key.
    staleTime: Infinity,
    meta: { persist: true },
  });
}

/** Chart of one side of a match (see birthChartQuery). */
export function useBirthChart(birth: BirthInput) {
  return useQuery(birthChartQuery(birth));
}

const MATCH_HISTORY_SIZE = 50; // the API keeps the last 50

export function useMatchHistory() {
  const signedIn = useSignedIn();
  return useQuery({
    enabled: signedIn,
    queryKey: astrologyKeys.matches,
    queryFn: async ({ signal }) =>
      (
        await apiRequest(
          `/me/matching?page=1&pageSize=${String(MATCH_HISTORY_SIZE)}`,
          z.object({ items: z.array(matchListItemSchema) }),
          { signal },
        )
      ).items,
    meta: { persist: true },
  });
}

/** Route id of the unsaved match screen (/matching/preview), used by guests. */
export const MATCH_PREVIEW_ID = 'preview';

/** A match calculated without saving it (guests have no history). Kept in memory for the result screen. */
export function useMatchPreview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: MatchRequest) =>
      apiRequest('/matching/preview', matchReportSchema, {
        method: 'POST',
        body: request,
        auth: 'optional',
      }),
    onSuccess: (report) => queryClient.setQueryData(astrologyKeys.matchPreview, report),
  });
}

/** The unsaved match shown after a guest's "Match". */
export function useLastMatchPreview() {
  return useQuery({
    queryKey: astrologyKeys.matchPreview,
    queryFn: (): MatchReport | null => null, // only ever filled by useMatchPreview
    enabled: false,
    staleTime: Infinity,
  });
}

export function useMatch(id: string) {
  return useQuery({
    queryKey: astrologyKeys.match(id),
    queryFn: ({ signal }) => apiRequest(`/me/matching/${id}`, matchReportSchema, { signal }),
    staleTime: Infinity, // a saved match never changes
    meta: { persist: true },
  });
}

/**
 * A match fresh from the server for the edit form. Not persisted: copies saved on the device
 * before the birth details were part of the report don't have them.
 */
export function useMatchForEdit(id: string) {
  return useQuery({
    queryKey: [...astrologyKeys.match(id), 'edit'],
    queryFn: ({ signal }) => apiRequest(`/me/matching/${id}`, matchReportSchema, { signal }),
    staleTime: 0,
    gcTime: 0,
  });
}

export function useCreateMatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: MatchRequest) =>
      apiRequest('/matching', matchReportSchema, { method: 'POST', body: request }),
    onSuccess: (report: MatchReport) => {
      queryClient.setQueryData(astrologyKeys.match(report.id), report);
      return queryClient.invalidateQueries({ queryKey: astrologyKeys.matches, exact: true });
    },
  });
}

/** Recalculates a saved match with changed details; it keeps its id. */
export function useUpdateMatch(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: MatchRequest) =>
      apiRequest(`/me/matching/${id}`, matchReportSchema, { method: 'PUT', body: request }),
    onSuccess: (report: MatchReport) => {
      queryClient.setQueryData(astrologyKeys.match(report.id), report);
      return queryClient.invalidateQueries({ queryKey: astrologyKeys.matches, exact: true });
    },
  });
}

export function useDeleteMatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest(`/me/matching/${id}`, null, { method: 'DELETE' }),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: astrologyKeys.match(id) });
      return queryClient.invalidateQueries({ queryKey: astrologyKeys.matches, exact: true });
    },
  });
}

export interface PanchangPlace {
  placeName: string;
  latitude: number;
  longitude: number;
  timeZoneId: string;
}

/** Query of one day's Panchang at a place; also fetched directly for the Kundli PDF. */
export function panchangQuery(date: string, place: PanchangPlace) {
  const { latitude: lat, longitude: long, timeZoneId: tz } = place;
  return queryOptions({
    queryKey: astrologyKeys.panchang(date, lat, long, tz),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        date,
        lat: lat.toFixed(5),
        long: long.toFixed(5),
        tz,
      });
      return (
        await apiRequest(`/panchang?${params.toString()}`, panchangResponseSchema, {
          signal,
          auth: 'optional', // open to guests
        })
      ).panchang;
    },
    staleTime: 12 * HOUR_MS, // a day's Panchang does not change
    meta: { persist: true },
  });
}

const NO_PLACE: PanchangPlace = { placeName: '', latitude: 0, longitude: 0, timeZoneId: '' };

export function usePanchang(date: string, place: PanchangPlace | null) {
  return useQuery({ ...panchangQuery(date, place ?? NO_PLACE), enabled: place !== null });
}

/** All 12 signs for the day, month or year containing `date` (IST). Public endpoint. */
export function useHoroscopes(period: HoroscopePeriod, date: string) {
  const start = horoscopePeriodStart(period, date);
  return useQuery({
    queryKey: astrologyKeys.horoscopes(period, start),
    queryFn: ({ signal }) =>
      apiRequest(`/horoscopes/${period}?date=${start}`, z.array(dailyHoroscopeSchema), {
        signal,
        auth: false,
      }),
    staleTime: 5 * 60 * 1000, // the astrologer may publish later
    meta: { persist: true },
  });
}

/** One sign for the day, month or year containing `date`; shares the cache of {@link useHoroscopes}. */
export function useHoroscope(period: HoroscopePeriod, date: string, sign: ZodiacSign | null) {
  const query = useHoroscopes(period, date);
  const horoscope = sign ? (query.data?.find((h) => h.sign === sign) ?? null) : null;
  return { ...query, horoscope };
}

/** All 12 signs for a date (IST). */
export function useDailyHoroscopes(date: string) {
  return useHoroscopes('daily', date);
}
