import * as SplashScreen from 'expo-splash-screen';
import { setStatusBarStyle } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors, serifFamily } from '@/theme';

// Animated launch screen shown on every cold start. It opens on exactly what the native splash
// shows (gold emblem, EMBLEM dp wide, centred on `night`; see app.config.ts), so the hand-off is
// invisible. Then the emblem glows and lifts, the night sky opens around it and the name rises in.
// The app mounts and loads underneath the whole time, so this adds at most ~1 s to a fast start.
// Only the native driver is used (opacity/transform), so it stays smooth while JS is busy.

const EMBLEM = 160; // = imageWidth of the expo-splash-screen plugin
const LIFT = 52; // how far the emblem moves up to make room for the name
const INTRO_MS = 1100; // shortest time on screen before the exit may start
const EXIT_MS = 380;

// Star positions as fractions of the screen, with radius in dp. Fixed so every launch looks the same.
const STARS: readonly [number, number, number][] = [
  [0.12, 0.1, 1.4],
  [0.82, 0.08, 1.1],
  [0.66, 0.17, 1.6],
  [0.24, 0.24, 1],
  [0.9, 0.3, 1.3],
  [0.06, 0.42, 1.2],
  [0.94, 0.55, 1],
  [0.16, 0.66, 1.5],
  [0.78, 0.72, 1.2],
  [0.34, 0.84, 1],
  [0.6, 0.9, 1.4],
  [0.88, 0.88, 1.1],
  [0.08, 0.92, 1.2],
  [0.46, 0.06, 1],
];

interface AppSplashProps {
  /** Session and preferences are loaded; the splash may leave once its intro has played. */
  ready: boolean;
  /** Called after the exit animation, to unmount the splash. */
  onFinish: () => void;
}

export function AppSplash({ ready, onFinish }: AppSplashProps) {
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const [introDone, setIntroDone] = useState(false);

  const [intro] = useState(() => new Animated.Value(0)); // 0 → 1: glow, lift, sky
  const [title] = useState(() => new Animated.Value(0)); // 0 → 1: name and divider
  const [spin] = useState(() => new Animated.Value(0)); // slow turn of the outer ring
  const [twinkle] = useState(() => new Animated.Value(0));
  const [exit] = useState(() => new Animated.Value(0)); // 0 → 1: fade away

  useEffect(() => {
    // Light icons on the navy splash. Set once, not with a <StatusBar> element: unmounting one
    // would re-apply the root's default and undo the style the screen underneath has set on focus.
    setStatusBarStyle('light');
    // Normally the emblem's onLoadEnd hides the native splash; this is a fallback.
    const fallback = setTimeout(hideNativeSplash, 600);
    return () => clearTimeout(fallback);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loops = [
      Animated.loop(
        Animated.timing(spin, {
          toValue: 1,
          duration: 24000,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ),
      Animated.loop(
        Animated.sequence([
          Animated.timing(twinkle, {
            toValue: 1,
            duration: 900,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(twinkle, {
            toValue: 0,
            duration: 900,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      ),
    ];

    void AccessibilityInfo.isReduceMotionEnabled().then((reduceMotion) => {
      if (cancelled) return;
      if (reduceMotion) {
        intro.setValue(1);
        title.setValue(1);
        setIntroDone(true);
        return;
      }
      loops.forEach((loop) => loop.start());
      Animated.parallel([
        Animated.timing(intro, {
          toValue: 1,
          duration: 800,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(title, {
          toValue: 1,
          duration: 650,
          delay: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
      setTimeout(() => !cancelled && setIntroDone(true), INTRO_MS);
    });

    return () => {
      cancelled = true;
      loops.forEach((loop) => loop.stop());
    };
  }, [intro, title, spin, twinkle]);

  useEffect(() => {
    if (!ready || !introDone) return;
    Animated.timing(exit, {
      toValue: 1,
      duration: EXIT_MS,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(({ finished }) => finished && onFinish());
  }, [ready, introDone, exit, onFinish]);

  const size = Math.min(width, height);
  const ring = size * 0.92; // outer decorative ring
  const lift = intro.interpolate({ inputRange: [0, 1], outputRange: [0, -LIFT] });

  return (
    <Animated.View
      style={[
        styles.root,
        { opacity: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) },
      ]}
      accessibilityRole="image"
      accessibilityLabel={t('common.appName')}
    >
      {/* Night sky: soft indigo glow around the centre, fading to night at the edges. */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: intro }]}>
        <Svg width={width} height={height}>
          <Defs>
            <RadialGradient id="sky" cx="50%" cy="46%" rx="75%" ry="55%">
              <Stop offset="0" stopColor={colors.nightRaised} stopOpacity="0.95" />
              <Stop offset="1" stopColor={colors.night} stopOpacity="1" />
            </RadialGradient>
          </Defs>
          <Rect width={width} height={height} fill="url(#sky)" />
        </Svg>
      </Animated.View>

      {/* Stars in two groups that twinkle against each other. */}
      {[0, 1].map((group) => (
        <Animated.View
          key={group}
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: Animated.multiply(
                intro,
                twinkle.interpolate({
                  inputRange: [0, 1],
                  outputRange: group === 0 ? [0.9, 0.35] : [0.35, 0.9],
                }),
              ),
            },
          ]}
        >
          <Svg width={width} height={height}>
            {STARS.filter((_, i) => i % 2 === group).map(([x, y, r]) => (
              <Circle key={`${x}-${y}`} cx={x * width} cy={y * height} r={r} fill={colors.gold} />
            ))}
          </Svg>
        </Animated.View>
      ))}

      {/* Everything that moves with the emblem. */}
      <Animated.View style={[styles.centre, { transform: [{ translateY: lift }] }]}>
        {/* Concentric gold rings opening out from the emblem; the outer one turns slowly. */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.rings,
            {
              width: ring,
              height: ring,
              opacity: intro,
              transform: [
                { scale: intro.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
                {
                  rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }),
                },
              ],
            },
          ]}
        >
          <Svg width={ring} height={ring}>
            <Circle
              cx={ring / 2}
              cy={ring / 2}
              r={ring / 2 - 1}
              stroke={colors.gold}
              strokeOpacity={0.22}
              strokeWidth={1}
              strokeDasharray="2 7"
              fill="none"
            />
            <Circle
              cx={ring / 2}
              cy={ring / 2}
              r={ring * 0.38}
              stroke={colors.gold}
              strokeOpacity={0.14}
              strokeWidth={1}
              fill="none"
            />
            <Circle
              cx={ring / 2}
              cy={ring / 2}
              r={ring * 0.27}
              stroke={colors.gold}
              strokeOpacity={0.1}
              strokeWidth={1}
              fill="none"
            />
            <Circle cx={ring / 2} cy={1.5} r={2.5} fill={colors.gold} fillOpacity={0.7} />
            <Circle cx={ring / 2} cy={ring - 1.5} r={2} fill={colors.gold} fillOpacity={0.5} />
          </Svg>
        </Animated.View>

        {/* Warm halo that swells behind the emblem. */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.halo,
            {
              opacity: intro,
              transform: [
                { scale: intro.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) },
              ],
            },
          ]}
        >
          <Svg width={HALO} height={HALO}>
            <Defs>
              <RadialGradient id="halo" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={colors.gold} stopOpacity="0.3" />
                <Stop offset="0.55" stopColor={colors.gold} stopOpacity="0.08" />
                <Stop offset="1" stopColor={colors.gold} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Circle cx={HALO / 2} cy={HALO / 2} r={HALO / 2} fill="url(#halo)" />
          </Svg>
        </Animated.View>

        <Animated.Image
          source={require('../../assets/splash-icon.png')}
          onLoadEnd={hideNativeSplash}
          fadeDuration={0}
          style={[
            styles.emblem,
            {
              transform: [
                {
                  scale: Animated.add(
                    intro.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }),
                    exit.interpolate({ inputRange: [0, 1], outputRange: [0, 0.08] }),
                  ),
                },
              ],
            },
          ]}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />

        {/* App name, rising in under the emblem. Both scripts, so it reads the same before the
            saved language has loaded. */}
        <Animated.View
          style={[
            styles.titleBlock,
            {
              opacity: title,
              transform: [
                { translateY: title.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
              ],
            },
          ]}
        >
          <Text
            style={styles.name}
            maxFontSizeMultiplier={1.2}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {t('common.appName', { lng: 'en' })}
          </Text>
          <View style={styles.dividerRow}>
            <Animated.View style={[styles.divider, { transform: [{ scaleX: title }] }]} />
            <View style={styles.diamond} />
            <Animated.View style={[styles.divider, { transform: [{ scaleX: title }] }]} />
          </View>
          <Text style={styles.nameHi} maxFontSizeMultiplier={1.2}>
            {t('common.appName', { lng: 'hi' })}
          </Text>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const HALO = EMBLEM * 2.1;

let nativeSplashHidden = false;
function hideNativeSplash() {
  if (nativeSplashHidden) return;
  nativeSplashHidden = true;
  SplashScreen.hide();
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.night,
    zIndex: 1000,
    elevation: 1000,
  },
  // Centred on the screen so the emblem starts exactly where the native splash draws it.
  centre: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rings: { position: 'absolute' },
  halo: { position: 'absolute', width: HALO, height: HALO },
  emblem: { width: EMBLEM, height: EMBLEM },
  // Hangs below the emblem without moving it off centre.
  titleBlock: {
    position: 'absolute',
    top: '50%',
    marginTop: EMBLEM / 2 + 34,
    left: 24,
    right: 24,
    alignItems: 'center',
  },
  name: {
    fontFamily: serifFamily,
    fontSize: 34,
    lineHeight: 46,
    letterSpacing: 1.5,
    color: colors.gold,
    textAlign: 'center',
    // Full width: Android measures this font with letter spacing a little short when the text
    // shrinks to fit, which pushed the second word onto a hidden line.
    alignSelf: 'stretch',
  },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  divider: {
    width: 44,
    height: StyleSheet.hairlineWidth * 2,
    backgroundColor: colors.gold,
    opacity: 0.6,
  },
  diamond: {
    width: 6,
    height: 6,
    backgroundColor: colors.gold,
    transform: [{ rotate: '45deg' }],
  },
  nameHi: {
    fontFamily: serifFamily,
    fontSize: 17,
    lineHeight: 30,
    letterSpacing: 0.5,
    color: colors.lavender,
    marginTop: 6,
    textAlign: 'center',
    // Full width: Android measures this font with letter spacing a little short when the text
    // shrinks to fit, which pushed the second word onto a hidden line.
    alignSelf: 'stretch',
  },
});
