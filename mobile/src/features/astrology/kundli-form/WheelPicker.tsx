import { useEffect, useRef, useState } from 'react';
import {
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
}

/**
 * One snapping wheel column, drawn the same on iOS and Android (plain ScrollView, no native
 * picker). Put several in a `WheelFrame`, which draws the navy band behind the middle row.
 */
export function WheelColumn<T extends string | number>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: WheelColumnProps<T>) {
  const ref = useRef<ScrollViewInstance>(null);
  const found = options.findIndex((o) => o.value === value);
  const selected = found < 0 ? 0 : found;
  // Row under the band while the wheel moves, so the styling follows the finger.
  const [live, setLive] = useState(selected);
  const settled = useRef(selected);

  // Follow value changes from outside (e.g. day clamped when the month changes, a preset).
  useEffect(() => {
    if (settled.current !== selected) {
      settled.current = selected;
      setLive(selected);
      ref.current?.scrollTo({ y: selected * WHEEL_ITEM_HEIGHT, animated: true });
    }
  }, [selected]);

  const indexAt = (y: number) =>
    Math.max(0, Math.min(options.length - 1, Math.round(y / WHEEL_ITEM_HEIGHT)));

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = indexAt(e.nativeEvent.contentOffset.y);
    if (i !== live) setLive(i);
  };

  const settle = (y: number) => {
    const i = indexAt(y);
    setLive(i);
    // A slow drag can stop between rows (no fling, so no native snap): centre the row.
    if (Math.abs(y - i * WHEEL_ITEM_HEIGHT) > 1)
      ref.current?.scrollTo({ y: i * WHEEL_ITEM_HEIGHT, animated: true });
    if (i !== settled.current) {
      settled.current = i;
      const option = options[i];
      if (option) onChange(option.value);
    }
  };

  const step = (delta: number) => {
    const i = Math.max(0, Math.min(options.length - 1, selected + delta));
    const option = options[i];
    if (option && i !== selected) {
      settled.current = i;
      setLive(i);
      ref.current?.scrollTo({ y: i * WHEEL_ITEM_HEIGHT, animated: true });
      onChange(option.value);
    }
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
        onLayout={() => ref.current?.scrollTo({ y: selected * WHEEL_ITEM_HEIGHT, animated: false })}
        onScroll={onScroll}
        onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.y)}
        onScrollEndDrag={(e) => {
          // No fling → no momentum event on some devices; settle once the snap has landed.
          const velocity = e.nativeEvent.velocity?.y ?? 0;
          if (Math.abs(velocity) < 0.05) settle(e.nativeEvent.contentOffset.y);
        }}
      >
        {options.map((option, i) => {
          const distance = Math.abs(i - live);
          return (
            <Pressable
              key={String(option.value)}
              importantForAccessibility="no"
              onPress={() => step(i - selected)}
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
