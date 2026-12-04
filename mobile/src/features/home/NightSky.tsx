import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors } from '@/theme';

const STARS: [number, number, number][] = [
  [250, 60, 1.6],
  [292, 40, 2.2],
  [330, 74, 1.6],
  [356, 52, 1.3],
  [300, 104, 1.8],
  [262, 128, 1.3],
  [40, 160, 1],
  [120, 30, 1],
  [190, 90, 0.9],
  [360, 190, 1],
];

/** Decorative backdrop for the Home hero: violet glow, a small constellation, the logo emblem. */
export function NightSky() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg
        width="100%"
        height={420}
        viewBox="0 0 390 420"
        preserveAspectRatio="xMaxYMin slice"
        style={styles.sky}
      >
        <Defs>
          <RadialGradient id="homeGlow" cx="80%" cy="10%" r="70%">
            <Stop offset="0" stopColor={colors.violet} stopOpacity={0.55} />
            <Stop offset="1" stopColor={colors.night} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="390" height="420" fill="url(#homeGlow)" />
        <G stroke={colors.gold} strokeOpacity={0.28} strokeWidth={0.8} fill="none">
          <Path d="M250 60 L292 40 L330 74 L356 52" />
          <Path d="M292 40 L300 104 L262 128" />
        </G>
        <G fill={colors.ivory}>
          {STARS.map(([cx, cy, r]) => (
            <Circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />
          ))}
        </G>
      </Svg>
      <Image
        source={require('../../../assets/brand/logo-emblem-gold.png')}
        style={styles.emblem}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

const styles = StyleSheet.create({
  sky: { position: 'absolute', top: 0, left: 0 },
  emblem: {
    position: 'absolute',
    top: 18,
    right: -58,
    width: 230,
    height: 230 * (679 / 614),
    opacity: 0.16,
  },
});
