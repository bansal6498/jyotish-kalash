import { View, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { colors } from '@/theme';

const SIZE = 148;
const STROKE = 12;
const R = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * R;

/** Guna Milan score as a ring (total of max), with the number in the middle. */
export function ScoreRing({
  total,
  max,
  caption,
  label,
}: {
  total: number;
  max: number;
  caption: string;
  label: string;
}) {
  const fraction = Math.max(0, Math.min(1, total / max));
  const tone = fraction < 0.5 ? colors.error : fraction < 25 / 36 ? colors.warning : colors.success;
  return (
    <View style={styles.wrap} accessible accessibilityRole="image" accessibilityLabel={label}>
      <Svg width={SIZE} height={SIZE}>
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={R}
          stroke={colors.surfaceMuted}
          strokeWidth={STROKE}
          fill="none"
        />
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={R}
          stroke={tone}
          strokeWidth={STROKE}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${String(CIRCUMFERENCE * fraction)} ${String(CIRCUMFERENCE)}`}
          // Start at 12 o'clock.
          transform={`rotate(-90 ${String(SIZE / 2)} ${String(SIZE / 2)})`}
        />
      </Svg>
      <View style={styles.centre}>
        <AppText variant="display">{String(total)}</AppText>
        <AppText variant="caption" color="textMuted">
          {caption}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: SIZE, height: SIZE, alignSelf: 'center' },
  centre: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
