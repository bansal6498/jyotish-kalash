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
}

export function NorthIndianChart({
  lagna,
  placements,
  retrograde,
  label,
  size,
}: NorthIndianChartProps) {
  const { t } = useTranslation();
  const language = useLanguage();
  const houses = housesFrom(lagna, placements);
  const regular = fontFamily(language, 'regular');
  const bold = fontFamily(language, 'bold');

  return (
    // Clipped to the rounded frame so the diagonals stop at its corners.
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ borderRadius: (18 * size) / 400, overflow: 'hidden' }}
    >
      <Svg width={size} height={size} viewBox="0 0 400 400">
        <Rect x={0} y={0} width={400} height={400} rx={18} fill={colors.night} />
        <G stroke={colors.gold} strokeOpacity={0.55} strokeWidth={1.5} fill="none">
          <Rect x={1} y={1} width={398} height={398} rx={18} />
          <Line x1={1} y1={1} x2={399} y2={399} />
          <Line x1={399} y1={1} x2={1} y2={399} />
          <Polygon points="200,1 399,200 200,399 1,200" />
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
          if (house.house === 1)
            lines.unshift({ key: 'asc', text: t('astro.ascendantShort'), strong: true });
          const small = SMALL_HOUSES.has(house.house);
          const lineHeight = small ? 17 : 20;
          const fontSize = small ? 14 : 16;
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
                fontSize={12}
                fontFamily={regular}
                fill={colors.lavenderMuted}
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
                    fontFamily={line.strong ? bold : regular}
                    fill={line.strong ? colors.gold : colors.ivory}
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
