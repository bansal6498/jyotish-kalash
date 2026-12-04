import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { useLanguage } from '@/components/useLanguage';
import { colors, fontFamily } from '@/theme';

export const VASTU_TEAL = '#7FD1B9';

export type Direction = 'n' | 'ne' | 'e' | 'se' | 'sw';
/** Clockwise from north, in degrees. */
const ANGLE: Record<Direction, number> = { n: 0, ne: 45, e: 90, se: 135, sw: 225 };

/** Vastu compass with the needle on `direction`; N/S/E/W letters only when it is big enough to read. */
export function Compass({ direction, size = 92 }: { direction: Direction; size?: number }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const font = fontFamily(language, 'bold');
  const angle = ANGLE[direction];
  const labels = size >= 72;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('home.vastu.compassA11y', {
        direction: t(`home.vastu.dir.${direction}`),
      })}
    >
      <Svg width={size} height={size} viewBox="0 0 92 92">
        <Circle
          cx={46}
          cy={46}
          r={43}
          fill={colors.night}
          stroke={VASTU_TEAL}
          strokeOpacity={0.5}
          strokeWidth={labels ? 1 : 2}
        />
        <Circle
          cx={46}
          cy={46}
          r={31}
          fill="none"
          stroke={colors.gold}
          strokeOpacity={0.35}
          strokeDasharray="2 4"
        />
        <Path
          d="M46 10v6M46 76v6M10 46h6M76 46h6"
          stroke={colors.gold}
          strokeOpacity={0.6}
          strokeWidth={labels ? 1 : 2.5}
        />
        {/* Needle drawn pointing north-east, turned to the direction. */}
        <G transform={`rotate(${angle - 45} 46 46)`}>
          <Path d="M46 46 66 26 50 42z" fill={colors.gold} />
          <Path d="M46 46 26 66 42 50z" fill={colors.ivory} fillOpacity={0.35} />
        </G>
        <Circle cx={46} cy={46} r={3.5} fill={colors.gold} />
        {labels && (
          <G fontFamily={font} fontSize={10} fill={colors.ivory} textAnchor="middle">
            <SvgText x={46} y={25}>
              {t('home.vastu.cardinal.n')}
            </SvgText>
            <SvgText x={46} y={75}>
              {t('home.vastu.cardinal.s')}
            </SvgText>
            <SvgText x={23} y={50}>
              {t('home.vastu.cardinal.w')}
            </SvgText>
            <SvgText x={70} y={50}>
              {t('home.vastu.cardinal.e')}
            </SvgText>
          </G>
        )}
      </Svg>
    </View>
  );
}
