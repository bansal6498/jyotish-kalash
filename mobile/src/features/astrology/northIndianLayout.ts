import type { TFunction } from 'i18next';
import { housesFrom, type Planet, type ZodiacSign } from '@/features/astrology/types';

// 400×400 North Indian chart: houses are fixed (1 at the top centre, counter-clockwise) and
// the signs rotate with the lagna. Same layout as the admin chart. Shared by the in-app chart
// (react-native-svg) and the PDF (plain SVG markup).

/** Outer diamond, also drawn as the faint fill. */
export const CHART_DIAMOND = '200,2 398,200 200,398 2,200';
/** The lagna (1st) house, tinted. */
export const CHART_LAGNA_HOUSE = '200,2 299,101 200,200 101,101';

const HOUSE_CENTRES: readonly (readonly [number, number])[] = [
  [200, 100],
  [100, 33],
  [33, 100],
  [100, 200],
  [33, 300],
  [100, 367],
  [200, 300],
  [300, 367],
  [367, 300],
  [300, 200],
  [367, 100],
  [300, 33],
];
const SIGN_NUMBER_POSITIONS: readonly (readonly [number, number])[] = [
  [200, 182],
  [100, 82],
  [82, 104],
  [182, 204],
  [80, 304],
  [100, 322],
  [200, 222],
  [300, 322],
  [320, 304],
  [218, 204],
  [320, 104],
  [300, 82],
];
// Corner triangles (2, 3, 5, 6, 8, 9, 11, 12) are smaller than the diamonds.
const SMALL_HOUSES = new Set([2, 3, 5, 6, 8, 9, 11, 12]);

export interface ChartLabel {
  key: string;
  x: number;
  y: number;
  text: string;
  fontSize: number;
  /** sign = house's sign number, asc = ascendant marker, planet = a planet. */
  kind: 'sign' | 'asc' | 'planet';
}

/** Every text of a North Indian chart, positioned in the 400×400 box (y is the baseline). */
export function northIndianLabels({
  lagna,
  placements,
  retrograde,
  markAscendant,
  t,
}: {
  lagna: ZodiacSign;
  placements: { planet: Planet; sign: ZodiacSign }[];
  retrograde: ReadonlySet<Planet>;
  markAscendant: boolean;
  t: TFunction;
}): ChartLabel[] {
  return housesFrom(lagna, placements).flatMap((house, index) => {
    const [cx, cy] = HOUSE_CENTRES[index] ?? [0, 0];
    const [sx, sy] = SIGN_NUMBER_POSITIONS[index] ?? [0, 0];
    const lines: { key: string; text: string; kind: 'asc' | 'planet' }[] = house.planets.map(
      (p) => ({
        key: p,
        text:
          t(`astro.planetShort.${p}`) +
          // Rahu and Ketu are always retrograde, so charts do not mark them.
          (retrograde.has(p) && p !== 'rahu' && p !== 'ketu'
            ? `(${t('astro.retrogradeShort')})`
            : ''),
        kind: 'planet',
      }),
    );
    if (house.house === 1 && markAscendant)
      lines.unshift({ key: 'asc', text: t('astro.ascendantShort'), kind: 'asc' });
    const small = SMALL_HOUSES.has(house.house);
    const lineHeight = small ? 18 : 23;
    const fontSize = small ? 15 : 18;
    // Two columns when a corner house gets crowded.
    const columns = small && lines.length > 3 ? 2 : 1;
    const rows = Math.ceil(lines.length / columns);
    const top = cy - ((rows - 1) * lineHeight) / 2;
    const sign: ChartLabel = {
      key: `${String(house.house)}-sign`,
      x: sx,
      y: sy + 4,
      text: String(house.signNumber),
      fontSize: 14,
      kind: 'sign',
    };
    return [
      sign,
      ...lines.map((line, i): ChartLabel => {
        const column = columns === 2 ? (i % 2 === 0 ? -18 : 18) : 0;
        const row = columns === 2 ? Math.floor(i / 2) : i;
        return {
          key: `${String(house.house)}-${line.key}`,
          x: cx + column,
          // SVG text sits on its baseline; nudge down by ~⅓ of the size to centre it.
          y: top + row * lineHeight + fontSize / 3,
          text: line.text,
          fontSize,
          kind: line.kind,
        };
      }),
    ];
  });
}
