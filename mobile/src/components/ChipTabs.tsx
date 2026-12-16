import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  View,
  Pressable,
  ScrollView,
  StyleSheet,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { AppText } from '@/components/AppText';
import { useHeaderOverlap } from '@/components/Screen';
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
  fill = false,
}: {
  tabs: readonly ChipTab<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
  /** Stretch the chips evenly across the whole row (for a few tabs that always fit). */
  fill?: boolean;
}) {
  const scroller = useRef<ScrollViewInstance>(null);
  const offsets = useRef(new Map<string, number>());

  useEffect(() => {
    const x = offsets.current.get(value);
    if (x !== undefined) scroller.current?.scrollTo({ x: Math.max(0, x - 48), animated: true });
  }, [value]);

  const chips = tabs.map((tab) => {
    const selected = tab.value === value;
    return (
      <Pressable
        key={tab.value}
        accessibilityRole="tab"
        accessibilityState={{ selected }}
        onLayout={(e) => {
          const x = e.nativeEvent.layout.x;
          offsets.current.set(tab.value, x);
          // On mount (e.g. the pinned copy appearing), start with the selected tab in view.
          if (selected) scroller.current?.scrollTo({ x: Math.max(0, x - 48), animated: false });
        }}
        onPress={() => onChange(tab.value)}
        style={({ pressed }) => [
          styles.chip,
          fill && styles.chipFill,
          selected && styles.chipSelected,
          pressed && styles.pressed,
        ]}
      >
        <AppText
          size={14}
          weight="medium"
          color={selected ? 'textOnPrimary' : 'ink'}
          numberOfLines={1}
          {...(fill ? { align: 'center' as const } : {})}
        >
          {tab.label}
        </AppText>
      </Pressable>
    );
  });

  // Equal widths need a plain row: a sideways ScrollView sizes chips by their labels.
  if (fill) {
    return (
      <View accessibilityRole="tablist" style={[styles.row, style]}>
        {chips}
      </View>
    );
  }
  return (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      style={[styles.scroller, style]}
      contentContainerStyle={styles.chips}
    >
      {chips}
    </ScrollView>
  );
}

/**
 * Section tabs that stay at the top of a Screen while the page scrolls.
 *
 * Not `stickyHeaderIndices`: on the New Architecture React Native copies a sticky header's offset
 * into JS state with a delay, so any re-render while changing section (a new tab value, the pager
 * height) briefly puts the stuck tabs back at a stale offset and they jump down. Instead the tabs
 * sit in the page as usual, and once the page scrolls past them a second copy is pinned over the
 * top of the Screen (its `overlay`).
 *
 * `settle` (call on every section change) keeps the tabs pinned with the new section starting just
 * under them. `minHeight` (for the section pager) keeps the content under the tabs at least a
 * screen tall, so a short section can't clamp the scroll and drop the tabs.
 */
export function useStickyTabs(page: RefObject<ScrollViewInstance | null>) {
  const state = useRef({ offset: 0, top: -1, pinned: false });
  const [pinned, setPinned] = useState(false);
  const [viewport, setViewport] = useState(0);
  const [tabsHeight, setTabsHeight] = useState(0);
  const handlers = useMemo(() => {
    const m = state.current;
    const update = () => {
      const next = m.top >= 0 && m.offset > m.top;
      if (next !== m.pinned) {
        m.pinned = next;
        setPinned(next);
      }
    };
    return {
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        m.offset = e.nativeEvent.contentOffset.y;
        update();
      },
      /** The page ScrollView's own layout (Screen `onScrollLayout`). */
      onViewport: (e: LayoutChangeEvent) => setViewport(e.nativeEvent.layout.height),
      /** `pinAt`: the page offset at which the in-page tabs line up with the pinned copy. */
      onTabsLayout: (pinAt: number, height: number) => {
        m.top = pinAt;
        setTabsHeight(height);
        update();
      },
      settle: () => {
        if (m.offset > m.top) page.current?.scrollTo({ y: m.top + 1, animated: false });
      },
    };
  }, [page]);
  return { ...handlers, pinned, minHeight: Math.max(0, viewport - tabsHeight) };
}

type TabsProps<T extends string> = {
  sticky: ReturnType<typeof useStickyTabs>;
  /** The tabs' left/right distance from the screen edge. */
  inset: number;
  tabs: readonly ChipTab<T>[];
  value: T;
  onChange: (value: T) => void;
  fill?: boolean;
};

/** The tab row in the page: opaque and full-bleed. */
export function StickyChipTabs<T extends string>({ sticky, inset, ...tabs }: TabsProps<T>) {
  const overlap = useHeaderOverlap();
  return (
    <View
      // The pinned copy pads `overlap` more (that part sits under the header's curve), so it lines
      // up with these tabs once the page has scrolled `overlap` short of this row's top.
      onLayout={(e) =>
        sticky.onTabsLayout(e.nativeEvent.layout.y - overlap, e.nativeEvent.layout.height)
      }
      style={[styles.bar, styles.inPage, { paddingTop: 6, paddingHorizontal: inset }]}
    >
      <ChipTabs {...tabs} />
    </View>
  );
}

/** The pinned copy, for the Screen's `overlay`; shown only while the page is past the tabs. */
export function PinnedChipTabs<T extends string>({ sticky, inset, ...tabs }: TabsProps<T>) {
  const overlap = useHeaderOverlap();
  if (!sticky.pinned) return null;
  return (
    <View style={[styles.bar, { paddingTop: overlap + 6, paddingHorizontal: inset }]}>
      <ChipTabs {...tabs} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.background, paddingBottom: 8 },
  inPage: { marginHorizontal: -16 },
  scroller: { flexGrow: 0 },
  chips: { gap: 8, paddingRight: 8, alignItems: 'center' },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  chipFill: { flexGrow: 1, flexBasis: 0, minWidth: 0, paddingHorizontal: 8, alignItems: 'center' },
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
