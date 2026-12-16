import { useEffect, useRef } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { AppText } from '@/components/AppText';
import { colors } from '@/theme';

export interface NavyTab<T extends string> {
  value: T;
  label: string;
}

/**
 * Section tabs on a navy header: outlined ivory pills, the selected one solid gold. Wraps onto a
 * second row so every tab is always in view; with `scrollable` it is one row that scrolls sideways
 * (the selected tab is kept in view) and `contentInset` pads its ends.
 */
export function NavyTabs<T extends string>({
  tabs,
  value,
  onChange,
  accessibilityLabel,
  style,
  scrollable = false,
  contentInset = 0,
}: {
  tabs: readonly NavyTab<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  scrollable?: boolean;
  contentInset?: number;
}) {
  const scroller = useRef<ScrollViewInstance>(null);
  const offsets = useRef(new Map<string, { x: number; width: number }>());

  useEffect(() => {
    if (!scrollable) return;
    const box = offsets.current.get(value);
    if (box) scroller.current?.scrollTo({ x: Math.max(0, box.x - 48), animated: true });
  }, [scrollable, value]);

  const items = tabs.map((tab) => {
    const selected = tab.value === value;
    return (
      <Pressable
        key={tab.value}
        onLayout={(e) => {
          const { x, width } = e.nativeEvent.layout;
          offsets.current.set(tab.value, { x, width });
        }}
        accessibilityRole="tab"
        accessibilityState={{ selected }}
        onPress={() => onChange(tab.value)}
        style={({ pressed }) => [
          styles.tab,
          selected && styles.tabSelected,
          pressed && !selected && styles.pressed,
        ]}
      >
        {/* One line: Android can measure Devanagari too narrow, wrap it and clip the rest. */}
        <AppText
          size={14}
          weight={selected ? 'bold' : 'medium'}
          color={selected ? 'ink' : 'ivory'}
          numberOfLines={1}
        >
          {tab.label}
        </AppText>
      </Pressable>
    );
  });

  if (scrollable) {
    return (
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="tablist"
        {...(accessibilityLabel ? { accessibilityLabel } : {})}
        style={style}
        contentContainerStyle={[styles.row, { paddingHorizontal: contentInset }]}
      >
        {items}
      </ScrollView>
    );
  }

  return (
    <View
      style={[styles.tabs, style]}
      accessibilityRole="tablist"
      {...(accessibilityLabel ? { accessibilityLabel } : {})}
    >
      {items}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  tab: {
    minHeight: 38,
    paddingHorizontal: 16,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: 'rgba(248,246,240,0.28)',
    justifyContent: 'center',
  },
  tabSelected: { backgroundColor: colors.gold, borderColor: colors.gold },
  pressed: { opacity: 0.7 },
});
