import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { useHeaderOverlap } from '@/components/Screen';
import { SerifText } from '@/features/home/ui';
import { colors } from '@/theme';

const POINTS = ['matching.emptyPoint1', 'matching.emptyPoint2', 'matching.emptyPoint3'] as const;

/** No saved matches yet: two joined rings, what a match shows, and a button to start one. */
export function MatchEmptyState({ note, onAdd }: { note?: string; onAdd: () => void }) {
  const { t } = useTranslation();
  const overlap = useHeaderOverlap();
  return (
    <ScrollView contentContainerStyle={[styles.wrap, { paddingTop: 24 + overlap }]}>
      <View
        style={styles.art}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Svg width={180} height={120} viewBox="0 0 180 120">
          <G fill="none" stroke={colors.antiqueGold} strokeWidth={1.5}>
            <Circle cx={68} cy={60} r={40} />
            <Circle cx={112} cy={60} r={40} />
          </G>
          <G fill="none" stroke={colors.gold} strokeOpacity={0.35}>
            <Circle cx={68} cy={60} r={50} strokeDasharray="2 6" />
            <Circle cx={112} cy={60} r={50} strokeDasharray="2 6" />
          </G>
          <G fill={colors.gold}>
            <Circle cx={22} cy={22} r={2} />
            <Circle cx={160} cy={18} r={1.6} />
            <Circle cx={166} cy={100} r={2} />
            <Circle cx={14} cy={96} r={1.4} />
          </G>
        </Svg>
        <View style={styles.heart}>
          <Ionicons name="heart" size={22} color={colors.gold} />
        </View>
      </View>

      <SerifText size={24} style={styles.centered} accessibilityRole="header">
        {t('matching.empty')}
      </SerifText>
      <AppText size={15} color="inkMuted" align="center">
        {t('matching.emptyHint')}
      </AppText>

      <View style={styles.points}>
        {POINTS.map((key) => (
          <View key={key} style={styles.point}>
            <Ionicons name="checkmark-circle" size={18} color={colors.goldText} />
            <AppText size={14} style={styles.flex}>
              {t(key)}
            </AppText>
          </View>
        ))}
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={onAdd}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Ionicons name="add" size={20} color={colors.ink} />
        <AppText size={15} weight="bold" color="ink">
          {t('matching.newMatch')}
        </AppText>
      </Pressable>

      {note !== undefined && (
        <AppText size={12.5} color="inkMuted" align="center">
          {note}
        </AppText>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'stretch',
    gap: 14,
    paddingHorizontal: 28,
    paddingVertical: 24,
  },
  art: { alignSelf: 'center', width: 180, height: 120, marginBottom: 4 },
  heart: {
    position: 'absolute',
    left: 90 - 20,
    top: 60 - 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centered: { textAlign: 'center' },
  flex: { flex: 1 },
  points: {
    marginTop: 4,
    padding: 16,
    gap: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
  point: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  button: {
    marginTop: 6,
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: colors.gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  pressed: { opacity: 0.75 },
});
