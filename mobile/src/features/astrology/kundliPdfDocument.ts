import type { QueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { panchangQuery } from '@/features/astrology/api';
import { kundliPdfHtml } from '@/features/astrology/kundliPdf';
import { panchangDate } from '@/features/astrology/panchangAtBirth';
import type { BirthInput, KundliResponse } from '@/features/astrology/types';

/** Fetches the birth-day Panchang and returns the Kundli PDF's HTML (used on native and web). */
export async function buildKundliPdfHtml(
  queryClient: QueryClient,
  kundli: KundliResponse,
  birth: BirthInput,
  t: TFunction,
  language: string,
): Promise<string> {
  const place = {
    placeName: birth.placeName,
    latitude: birth.latitude,
    longitude: birth.longitude,
    timeZoneId: birth.timeZoneId,
  };
  // A birth before sunrise belongs to the previous Vedic day.
  const sameDay = await queryClient.fetchQuery(panchangQuery(birth.birthDate, place));
  const day = panchangDate(birth, sameDay);
  const panchang =
    day === birth.birthDate ? sameDay : await queryClient.fetchQuery(panchangQuery(day, place));
  return kundliPdfHtml({ kundli, birth, panchang, t, language });
}
