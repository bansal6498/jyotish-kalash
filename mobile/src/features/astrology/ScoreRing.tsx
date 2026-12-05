import type { ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { colors } from '@/theme';

/** Default arc colour by the share of points: red under half, amber under 25 of 36, green above. */
function toneFor(fraction: number) {
  return fraction < 0.5 ? colors.error : fraction < 25 / 36 ? colors.warning : colors.success;
}

/**
 * Guna Milan score as a ring (total of max). Shows the number and a caption in the middle, or
 * `children` instead when given.
 */
export function ScoreRing({
  total,
  max,
  caption,
  label,
  size = 148,
  stroke = 12,
  color,
  trackColor = colors.surfaceMuted,
  children,
}: {
  total: number;
  max: number;
  caption?: string;
  /** What screen readers say for the whole ring. */
  label: string;
  size?: number;
  stroke?: number;
  color?: string;
  trackColor?: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const fraction = Math.max(0, Math.min(1, total / max));
  const c = size / 2;
  return (
    <View
      style={[styles.wrap, { width: size, height: size }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
    >
      <Svg width={size} height={size}>
        <Circle cx={c} cy={c} r={r} stroke={trackColor} strokeWidth={stroke} fill="none" />
        <Circle
          cx={c}
          cy={c}
          r={r}
          stroke={color ?? toneFor(fraction)}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${String(circumference * fraction)} ${String(circumference)}`}
          // Start at 12 o'clock.
          transform={`rotate(-90 ${String(c)} ${String(c)})`}
        />
      </Svg>
      <View style={styles.centre}>
        {children ?? (
          <>
            <AppText variant="display">{String(total)}</AppText>
            {caption !== undefined && (
              <AppText variant="caption" color="textMuted">
                {caption}
              </AppText>
            )}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'center' },
  centre: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
