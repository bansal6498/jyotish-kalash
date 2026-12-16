import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText } from '@/components/AppText';
import { colors } from '@/theme';

export interface NavyTab<T extends string> {
  value: T;
  label: string;
}

/**
 * Section tabs on a navy header: outlined ivory pills, the selected one solid gold. Wraps onto a
 * second row so every tab is always in view.
 */
export function NavyTabs<T extends string>({
  tabs,
  value,
  onChange,
  accessibilityLabel,
  style,
}: {
  tabs: readonly NavyTab<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[styles.tabs, style]}
      accessibilityRole="tablist"
      {...(accessibilityLabel ? { accessibilityLabel } : {})}
    >
      {tabs.map((tab) => {
        const selected = tab.value === value;
        return (
          <Pressable
            key={tab.value}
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
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
