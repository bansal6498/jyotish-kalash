import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Svg, { G, Line, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { useLanguage } from '@/components/useLanguage';
import { housesFrom, type Planet, type ZodiacSign } from '@/features/astrology/types';
import { colors } from '@/theme';
import { fontFamily } from '@/theme/typography';

// 400×400 North Indian chart: houses are fixed (1 at the top centre, counter-clockwise) and
// the signs rotate with the lagna. Same layout as the admin chart.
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

interface NorthIndianChartProps {
  lagna: ZodiacSign;
  placements: { planet: Planet; sign: ZodiacSign }[];
  retrograde: ReadonlySet<Planet>;
  /** Spoken by screen readers (the chart itself is a picture). */
  label: string;
  size: number;
  /** Mark house 1 as the ascendant (off for charts read from the Moon or Sun). */
  markAscendant?: boolean;
}

export function NorthIndianChart({
  lagna,
  placements,
  retrograde,
  label,
  size,
  markAscendant = true,
}: NorthIndianChartProps) {
  const { t } = useTranslation();
  const language = useLanguage();
  const houses = housesFrom(lagna, placements);
  const bold = fontFamily(language, 'bold');

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}>
      <Svg width={size} height={size} viewBox="0 0 400 400">
        <Polygon points="200,2 398,200 200,398 2,200" fill={colors.gold} fillOpacity={0.06} />
        {/* The lagna (1st) house is tinted. */}
        <Polygon points="200,2 299,101 200,200 101,101" fill={colors.gold} fillOpacity={0.22} />
        <G stroke={colors.antiqueGold} fill="none">
          <Rect x={2} y={2} width={396} height={396} rx={8} strokeWidth={2} />
          <G strokeWidth={1.7}>
            <Line x1={2} y1={2} x2={398} y2={398} />
            <Line x1={398} y1={2} x2={2} y2={398} />
            <Polygon points="200,2 398,200 200,398 2,200" />
          </G>
        </G>
        {houses.map((house, index) => {
          const [cx, cy] = HOUSE_CENTRES[index] ?? [0, 0];
          const [sx, sy] = SIGN_NUMBER_POSITIONS[index] ?? [0, 0];
          const lines: { key: string; text: string; strong: boolean }[] = house.planets.map(
            (p) => ({
              key: p,
              text:
                t(`astro.planetShort.${p}`) +
                // Rahu and Ketu are always retrograde, so charts do not mark them.
                (retrograde.has(p) && p !== 'rahu' && p !== 'ketu'
                  ? `(${t('astro.retrogradeShort')})`
                  : ''),
              strong: false,
            }),
          );
          if (house.house === 1 && markAscendant)
            lines.unshift({ key: 'asc', text: t('astro.ascendantShort'), strong: true });
          const small = SMALL_HOUSES.has(house.house);
          const lineHeight = small ? 18 : 23;
          const fontSize = small ? 15 : 18;
          // Two columns when a corner house gets crowded.
          const columns = small && lines.length > 3 ? 2 : 1;
          const rows = Math.ceil(lines.length / columns);
          const top = cy - ((rows - 1) * lineHeight) / 2;
          return (
            <G key={house.house}>
              <SvgText
                x={sx}
                y={sy + 4}
                textAnchor="middle"
                fontSize={14}
                fontFamily={bold}
                fill={colors.goldText}
              >
                {house.signNumber}
              </SvgText>
              {lines.map((line, i) => {
                const column = columns === 2 ? (i % 2 === 0 ? -18 : 18) : 0;
                const row = columns === 2 ? Math.floor(i / 2) : i;
                return (
                  <SvgText
                    key={line.key}
                    x={cx + column}
                    // SVG text sits on its baseline; nudge down by ~⅓ of the size to centre it.
                    y={top + row * lineHeight + fontSize / 3}
                    textAnchor="middle"
                    fontSize={fontSize}
                    fontFamily={bold}
                    fill={line.strong ? colors.saffron : colors.navy}
                  >
                    {line.text}
                  </SvgText>
                );
              })}
            </G>
          );
        })}
      </Svg>
    </View>
  );
}
