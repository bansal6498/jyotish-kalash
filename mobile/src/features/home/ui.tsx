import { router, type Href } from 'expo-router';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Rect, Stop } from 'react-native-svg';
import { AppText } from '@/components/AppText';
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
    <SerifText size={20} accessibilityRole="header">
      {children}
    </SerifText>
  );
}

/** Section heading with an optional "See all →" style link on the right. */
export function SectionHeader({
  title,
  link,
  linkLabel,
}: {
  title: string;
  link?: Href;
  linkLabel?: string;
}) {
  const { t } = useTranslation();
  return (
    <View style={headerStyles.row}>
      <View style={headerStyles.flex}>
        <SectionTitle>{title}</SectionTitle>
      </View>
      {link !== undefined && (
        <Pressable
          accessibilityRole="link"
          hitSlop={{ top: 4, bottom: 4, left: 12, right: 12 }}
          onPress={() => router.navigate(link)}
          style={({ pressed }) => [headerStyles.link, pressed && headerStyles.pressed]}
        >
          <AppText variant="caption" weight="bold" color="goldDeep">
            {`${linkLabel ?? t('home.seeAll')} →`}
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

const headerStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  /** 44pt tall touch target; the text stays the same size. */
  link: { minHeight: 44, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});

interface GradientProps {
  colors: readonly string[];
  /** Angle as in CSS linear-gradient (deg): 90 = left→right, 180 = top→bottom. */
  angle?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Linear gradient filling its parent (give the parent overflow: 'hidden' and a radius).
 * Sized from layout, so it follows the parent when content (e.g. wrapping chips) grows it;
 * the last stop is the solid fallback until the first layout.
 */
export function Gradient({ colors: stops, angle = 135, style }: GradientProps) {
  const id = useId().replace(/:/g, '');
  const [size, setSize] = useState<{ width: number; height: number }>();
  const rad = ((angle - 90) * Math.PI) / 180;
  const dx = Math.cos(rad) / 2;
  const dy = Math.sin(rad) / 2;
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: stops[stops.length - 1] }, style]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((s) => (s?.width === width && s.height === height ? s : { width, height }));
      }}
    >
      {size && (
        <Svg width={size.width} height={size.height}>
          <Defs>
            <LinearGradient id={id} x1={0.5 - dx} y1={0.5 - dy} x2={0.5 + dx} y2={0.5 + dy}>
              {stops.map((c, i) => (
                <Stop key={c + i} offset={i / Math.max(stops.length - 1, 1)} stopColor={c} />
              ))}
            </LinearGradient>
          </Defs>
          <Rect width={size.width} height={size.height} fill={`url(#${id})`} />
        </Svg>
      )}
    </View>
  );
}

/** Navy hero gradient shared by every page header (Panchang is the reference). */
export const HERO_GRADIENT = ['#2B2A6B', '#1B1D45', colors.night] as const;
export const HERO_GRADIENT_ANGLE = 165;

/**
 * Backdrop for navy page headers: the shared gradient plus faint gold orbit rings. Place it first
 * inside a header View that has overflow: 'hidden' and a rounded bottom.
 */
export function HeroBackdrop() {
  return (
    <>
      <Gradient colors={HERO_GRADIENT} angle={HERO_GRADIENT_ANGLE} />
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg
          width={320}
          height={260}
          viewBox="0 0 320 260"
          style={{ position: 'absolute', top: 0, right: 0 }}
        >
          <G fill="none" stroke={colors.gold} strokeOpacity={0.14}>
            <Circle cx={280} cy={60} r={70} />
            <Circle cx={280} cy={60} r={105} />
            <Circle cx={280} cy={60} r={140} strokeDasharray="2 6" />
          </G>
        </Svg>
      </View>
    </>
  );
}
