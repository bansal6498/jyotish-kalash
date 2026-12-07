import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Svg, { G, Line, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { useLanguage } from '@/components/useLanguage';
import {
  CHART_DIAMOND,
  CHART_LAGNA_HOUSE,
  northIndianLabels,
} from '@/features/astrology/northIndianLayout';
import type { Planet, ZodiacSign } from '@/features/astrology/types';
import { colors } from '@/theme';
import { fontFamily } from '@/theme/typography';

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
  const labels = northIndianLabels({ lagna, placements, retrograde, markAscendant, t });
  const bold = fontFamily(language, 'bold');

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}>
      <Svg width={size} height={size} viewBox="0 0 400 400">
        <Polygon points={CHART_DIAMOND} fill={colors.gold} fillOpacity={0.06} />
        {/* The lagna (1st) house is tinted. */}
        <Polygon points={CHART_LAGNA_HOUSE} fill={colors.gold} fillOpacity={0.22} />
        <G stroke={colors.antiqueGold} fill="none">
          <Rect x={2} y={2} width={396} height={396} rx={8} strokeWidth={2} />
          <G strokeWidth={1.7}>
            <Line x1={2} y1={2} x2={398} y2={398} />
            <Line x1={398} y1={2} x2={2} y2={398} />
            <Polygon points={CHART_DIAMOND} />
          </G>
        </G>
        {labels.map((label) => (
          <SvgText
            key={label.key}
            x={label.x}
            y={label.y}
            textAnchor="middle"
            fontSize={label.fontSize}
            fontFamily={bold}
            fill={
              label.kind === 'sign'
                ? colors.goldText
                : label.kind === 'asc'
                  ? colors.saffron
                  : colors.navy
            }
          >
            {label.text}
          </SvgText>
        ))}
      </Svg>
    </View>
  );
}
