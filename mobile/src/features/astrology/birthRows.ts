import type { TFunction } from 'i18next';
import type { DetailRow } from '@/features/astrology/BirthDetailsTable';
import { tithiKey } from '@/features/astrology/labels';
import { tithiAtBirth } from '@/features/astrology/panchangAtBirth';
import {
  wallTime,
  type BirthInput,
  type ChartResult,
  type Panchang,
} from '@/features/astrology/types';
import { formatDisplayDate, formatDisplayTime } from '@/lib/dates';

// Rows of the Birth details tables, shared by the Kundli screens and the Kundli PDF.

export interface BirthRow {
  label: string;
  value: (input: BirthInput) => string;
}

function coordinates(latitude: number, longitude: number): string {
  const lat = `${Math.abs(latitude).toFixed(2)}°${latitude >= 0 ? 'N' : 'S'}`;
  const lon = `${Math.abs(longitude).toFixed(2)}°${longitude >= 0 ? 'E' : 'W'}`;
  return `${lat}, ${lon}`;
}

/** The entered birth details, label and value per row (shared with the Kundli PDF). */
export function basicBirthRows(t: TFunction, language: string): BirthRow[] {
  return [
    { label: t('matching.name'), value: (b) => b.name },
    { label: t('profile.gender'), value: (b) => t(`profile.genders.${b.gender}`) },
    { label: t('matching.date'), value: (b) => formatDisplayDate(b.birthDate, language) },
    {
      label: t('matching.time'),
      value: (b) =>
        b.birthTime ? formatDisplayTime(b.birthTime, language) : t('matching.timeNotKnown'),
    },
    { label: t('matching.place'), value: (b) => b.placeName },
    { label: t('matching.coordinates'), value: (b) => coordinates(b.latitude, b.longitude) },
    { label: t('matching.timeZone'), value: (b) => b.timeZoneId },
  ];
}

/** Rows of the birth-day Panchang (shared with the Kundli PDF). */
export function birthPanchangRows({
  birth,
  chart,
  panchang: p,
  t,
  language,
}: {
  birth: BirthInput;
  chart: ChartResult;
  panchang: Panchang;
  t: TFunction;
  language: string;
}): DetailRow[] {
  const tithi = tithiAtBirth(birth, p);
  const tithiName = t(`astro.tithi.${tithiKey(tithi)}`);
  const atSunrise = (value: string) => t('kundli.atSunriseValue', { value });
  const month = t(`astro.month.${p.lunarMonth}`);
  const time = (iso: string) => formatDisplayTime(wallTime(iso), language);
  const rows: DetailRow[] = [
    { label: t('panchang.vara'), values: [t(`astro.weekday.${p.vara}`)] },
    {
      label: t('panchang.tithi'),
      values: [
        // Purnima and Amavasya already name their paksha.
        tithi === 15 || tithi === 30
          ? tithiName
          : `${t(`astro.paksha.${tithi <= 15 ? 'shukla' : 'krishna'}`)} ${tithiName}`,
      ],
    },
    {
      label: t('panchang.nakshatra'),
      values: [
        t('kundli.padaValue', {
          nakshatra: t(`astro.nakshatra.${chart.moonNakshatra}`),
          pada: chart.moonPada,
        }),
      ],
    },
    { label: t('panchang.yoga'), values: [atSunrise(t(`astro.yoga.${p.yoga}`))] },
    { label: t('panchang.karana'), values: [atSunrise(t(`astro.karana.${p.karana}`))] },
    {
      label: t('panchang.month'),
      values: [p.isAdhikaMonth ? t('panchang.adhika', { month }) : month],
    },
    { label: t('kundli.sunriseSunset'), values: [`${time(p.sunrise)} · ${time(p.sunset)}`] },
  ];
  return rows;
}
