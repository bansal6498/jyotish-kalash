import { useEffect, useRef } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { AppText } from '@/components/AppText';
import { colors } from '@/theme';

export interface ChipTab<T extends string> {
  value: T;
  label: string;
}

/**
 * Section tabs as light outlined pills (the selected one solid navy) in one row that scrolls
 * sideways, like the Shop categories. The selected tab is kept in view.
 */
export function ChipTabs<T extends string>({
  tabs,
  value,
  onChange,
  style,
}: {
  tabs: readonly ChipTab<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const scroller = useRef<ScrollViewInstance>(null);
  const offsets = useRef(new Map<string, number>());

  useEffect(() => {
    const x = offsets.current.get(value);
    if (x !== undefined) scroller.current?.scrollTo({ x: Math.max(0, x - 48), animated: true });
  }, [value]);

  return (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      style={[styles.scroller, style]}
      contentContainerStyle={styles.chips}
    >
      {tabs.map((tab) => {
        const selected = tab.value === value;
        return (
          <Pressable
            key={tab.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onLayout={(e) => offsets.current.set(tab.value, e.nativeEvent.layout.x)}
            onPress={() => onChange(tab.value)}
            style={({ pressed }) => [
              styles.chip,
              selected && styles.chipSelected,
              pressed && styles.pressed,
            ]}
          >
            <AppText
              size={14}
              weight="medium"
              color={selected ? 'textOnPrimary' : 'ink'}
              numberOfLines={1}
            >
              {tab.label}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroller: { flexGrow: 0 },
  chips: { gap: 8, paddingRight: 8, alignItems: 'center' },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  pressed: { opacity: 0.7 },
});
