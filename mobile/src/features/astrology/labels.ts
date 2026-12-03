import type { TFunction } from 'i18next';
import en from '@/i18n/locales/en.json';
import {
  PLANETS,
  ZODIAC_SIGNS,
  type Koota,
  type Planet,
  type ZodiacSign,
} from '@/features/astrology/types';

type TithiKey = keyof typeof en.astro.tithi;

/** Tithi 1–30 → its name key (1–14 repeat in each paksha; 15 Purnima, 30 Amavasya). */
export function tithiKey(n: number): TithiKey {
  if (n === 15) return 'purnima';
  if (n === 30) return 'amavasya';
  return `t${String(((n - 1) % 15) + 1)}` as TithiKey;
}

const isSign = (v: string): v is ZodiacSign => (ZODIAC_SIGNS as readonly string[]).includes(v);
const isPlanet = (v: string): v is Planet => (PLANETS as readonly string[]).includes(v);
const has = <T extends object>(table: T, key: string): key is Extract<keyof T, string> =>
  Object.hasOwn(table, key);

/** Translated attribute shown for each person in a koota row (e.g. the yoni animal). */
export function kootaValueLabel(t: TFunction, koota: Koota, value: string): string {
  switch (koota) {
    case 'varna':
      return has(en.astro.varnaValue, value) ? t(`astro.varnaValue.${value}`) : value;
    case 'vashya':
      return has(en.astro.vashyaValue, value) ? t(`astro.vashyaValue.${value}`) : value;
    case 'tara':
      return has(en.astro.taraValue, value) ? t(`astro.taraValue.${value}`) : value;
    case 'yoni':
      return has(en.astro.yoniValue, value) ? t(`astro.yoniValue.${value}`) : value;
    case 'gana':
      return has(en.astro.ganaValue, value) ? t(`astro.ganaValue.${value}`) : value;
    case 'nadi':
      return has(en.astro.nadiValue, value) ? t(`astro.nadiValue.${value}`) : value;
    case 'grahaMaitri':
      return isPlanet(value) ? t(`astro.planet.${value}`) : value;
    case 'bhakoot':
      return isSign(value) ? t(`astro.sign.${value}`) : value;
  }
}
