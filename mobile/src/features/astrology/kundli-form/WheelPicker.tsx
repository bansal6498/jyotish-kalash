import { useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { AppText } from '@/components/AppText';
import { colors } from '@/theme';

export const WHEEL_ITEM_HEIGHT = 46;
export const WHEEL_VISIBLE_ROWS = 5;
const PAD = WHEEL_ITEM_HEIGHT * Math.floor(WHEEL_VISIBLE_ROWS / 2);

export interface WheelOption<T> {
  value: T;
  label: string;
}

interface WheelColumnProps<T> {
  options: readonly WheelOption<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
  /** Wrap around (Dec → Jan, 59 → 00) instead of stopping at the ends. */
  loop?: boolean;
}

/** About this many rows are drawn for a looping wheel: room for a long fling either way. */
const LOOP_ROWS = 200;
// Web only: quiet time after the last scroll event before the wheel settles on a row.
const WEB_SETTLE_DELAY_MS = 120;

/**
 * One snapping wheel column, drawn the same on iOS and Android (plain ScrollView, no native
 * picker). Put several in a `WheelFrame`, which draws the navy band behind the middle row.
 * A looping wheel repeats its options and, each time it stops, jumps unseen back to the same
 * option in the middle copy, so it can be spun either way without end.
 */
export function WheelColumn<T extends string | number>({
  options,
  value,
  onChange,
  accessibilityLabel,
  loop = false,
}: WheelColumnProps<T>) {
  const ref = useRef<ScrollViewInstance>(null);
  const n = Math.max(1, options.length);
  // An odd number of copies, so there is a middle one.
  const copies = loop ? Math.max(3, Math.ceil(LOOP_ROWS / n) | 1) : 1;
  const mid = Math.floor(copies / 2);
  const rows = copies * n;
  const found = options.findIndex((o) => o.value === value);
  const selected = found < 0 ? 0 : found;
  const home = mid * n + selected;
  // Row under the band while the wheel moves, so the styling follows the finger.
  const [live, setLive] = useState(home);
  const settled = useRef(home);
  const settledCount = useRef(n);

  const scrollToRow = (row: number, animated: boolean) =>
    ref.current?.scrollTo({ y: row * WHEEL_ITEM_HEIGHT, animated });

  // Follow value changes from outside (e.g. day clamped when the month changes, a preset).
  useEffect(() => {
    if (settledCount.current !== n) {
      // The list itself changed (28–31 days): every row moved, so re-place without animation.
      settledCount.current = n;
      settled.current = home;
      setLive(home);
      scrollToRow(home, false);
      return;
    }
    if (settled.current % n === selected) return;
    let target = home;
    if (loop) {
      // Nearest row showing that option, so the wheel turns the short way round.
      const from = settled.current % n;
      let delta = (selected - from + n) % n;
      if (delta > n / 2) delta -= n;
      target = settled.current + delta;
    }
    settled.current = target;
    setLive(target);
    scrollToRow(target, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on value/list changes only
  }, [selected, n]);

  const rowAt = (y: number) => Math.max(0, Math.min(rows - 1, Math.round(y / WHEEL_ITEM_HEIGHT)));

  // react-native-web's ScrollView fires neither momentum nor drag-end events, so on the web the
  // wheel settles once scroll events have stopped for a moment.
  const webSettleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (webSettleTimer.current) clearTimeout(webSettleTimer.current);
    },
    [],
  );

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    const r = rowAt(y);
    if (r !== live) setLive(r);
    if (Platform.OS === 'web') {
      if (webSettleTimer.current) clearTimeout(webSettleTimer.current);
      webSettleTimer.current = setTimeout(() => {
        webSettleTimer.current = null;
        settle(y);
      }, WEB_SETTLE_DELAY_MS);
    }
  };

  const settle = (y: number) => {
    const r = rowAt(y);
    const index = r % n;
    const target = loop ? mid * n + index : r;
    setLive(target);
    if (target !== r) {
      // Same option in the middle copy: looks identical, so the jump is not seen.
      scrollToRow(target, false);
    } else if (Math.abs(y - r * WHEEL_ITEM_HEIGHT) > 1) {
      // A slow drag can stop between rows (no fling, so no native snap): centre the row.
      scrollToRow(r, true);
    }
    const changed = index !== settled.current % n;
    settled.current = target;
    if (changed) {
      const option = options[index];
      if (option) onChange(option.value);
    }
  };

  const step = (delta: number) => {
    let target = settled.current + delta;
    if (!loop) target = Math.max(0, Math.min(rows - 1, target));
    else if (target < 0 || target >= rows) target = mid * n + (((target % n) + n) % n);
    if (target === settled.current) return;
    const option = options[target % n];
    settled.current = target;
    setLive(target);
    scrollToRow(target, true);
    if (option) onChange(option.value);
  };

  return (
    <View
      style={styles.column}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ text: options[selected]?.label ?? '' }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        snapToInterval={WHEEL_ITEM_HEIGHT}
        decelerationRate="fast"
        scrollEventThrottle={16}
        nestedScrollEnabled
        contentContainerStyle={styles.content}
        onLayout={() => scrollToRow(settled.current, false)}
        onScroll={onScroll}
        onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.y)}
        onScrollEndDrag={(e) => {
          // No fling → no momentum event on some devices; settle once the snap has landed.
          const velocity = e.nativeEvent.velocity?.y ?? 0;
          if (Math.abs(velocity) < 0.05) settle(e.nativeEvent.contentOffset.y);
        }}
      >
        {Array.from({ length: options.length > 0 ? rows : 0 }, (_, i) => {
          const option = options[i % n];
          if (!option) return null;
          const distance = Math.abs(i - live);
          return (
            <Pressable
              key={i}
              importantForAccessibility="no"
              onPress={() => step(i - settled.current)}
              style={styles.item}
            >
              <AppText
                size={distance === 0 ? 19 : 16}
                weight="bold"
                color={distance === 0 ? 'gold' : 'inkMuted'}
                style={{ opacity: distance === 0 ? 1 : distance === 1 ? 0.95 : 0.45 }}
                numberOfLines={1}
              >
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Rounded ivory panel with column headings and the navy selection band behind the middle row. */
export function WheelFrame({
  headings,
  children,
}: {
  headings: readonly string[];
  children: React.ReactNode;
}) {
  return (
    <View style={styles.frame}>
      <View style={styles.headings}>
        {headings.map((h) => (
          <AppText
            key={h}
            variant="caption"
            weight="bold"
            color="goldDeep"
            align="center"
            style={styles.heading}
          >
            {h.toUpperCase()}
          </AppText>
        ))}
      </View>
      <View style={styles.wheels}>
        <View pointerEvents="none" style={styles.band} />
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: '#FAF8F3',
    paddingTop: 12,
    paddingBottom: 6,
  },
  headings: { flexDirection: 'row', paddingHorizontal: 8 },
  heading: { flex: 1, letterSpacing: 1 },
  wheels: {
    flexDirection: 'row',
    height: WHEEL_ITEM_HEIGHT * WHEEL_VISIBLE_ROWS,
    paddingHorizontal: 8,
  },
  band: {
    position: 'absolute',
    left: 8,
    right: 8,
    top: PAD,
    height: WHEEL_ITEM_HEIGHT,
    borderRadius: 12,
    backgroundColor: colors.night,
  },
  column: { flex: 1 },
  content: { paddingVertical: PAD },
  item: { height: WHEEL_ITEM_HEIGHT, alignItems: 'center', justifyContent: 'center' },
});
