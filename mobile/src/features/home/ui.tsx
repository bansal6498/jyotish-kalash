import { useId, type ReactNode } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors, maxFontSizeMultiplier, serifFamily, type ColorName } from '@/theme';

// Building blocks shared by the Home sections (night-sky look from the brand logo).

interface SerifTextProps extends TextProps {
  size: number;
  color?: ColorName;
}

/** Display serif (Tiro Devanagari Hindi) for headings; one font for both Hindi and English. */
export function SerifText({ size, color = 'ink', style, ...rest }: SerifTextProps) {
  return (
    <Text
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[
        { fontFamily: serifFamily, fontSize: size, lineHeight: Math.round(size * 1.45) },
        { color: colors[color] },
        style,
      ]}
      {...rest}
    />
  );
}

/** Section heading on the ivory part of Home. */
export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <SerifText size={21} accessibilityRole="header">
      {children}
    </SerifText>
  );
}

interface GradientProps {
  colors: readonly string[];
  /** Angle as in CSS linear-gradient (deg): 90 = left→right, 180 = top→bottom. */
  angle?: number;
  style?: StyleProp<ViewStyle>;
}

/** Linear gradient filling its parent (give the parent overflow: 'hidden' and a radius). */
export function Gradient({ colors: stops, angle = 135, style }: GradientProps) {
  const id = useId().replace(/:/g, '');
  const rad = ((angle - 90) * Math.PI) / 180;
  const dx = Math.cos(rad) / 2;
  const dy = Math.sin(rad) / 2;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1={0.5 - dx} y1={0.5 - dy} x2={0.5 + dx} y2={0.5 + dy}>
            {stops.map((c, i) => (
              <Stop key={c + i} offset={i / Math.max(stops.length - 1, 1)} stopColor={c} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
