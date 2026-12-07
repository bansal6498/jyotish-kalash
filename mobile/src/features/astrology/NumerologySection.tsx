import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import {
  formatSteps,
  numerologyFor,
  relationsFor,
  type NumberRelations,
  type NumerologyNumber,
  type Reduction,
} from '@/features/astrology/numerology';
import { Gradient, SerifText } from '@/features/home/ui';
import { colors, statusTones, type StatusTone } from '@/theme';

type Kind = 'mulank' | 'bhagyank';

/** One number: navy medallion with the digit, the Hindi name, English label, meaning and working. */
function NumberCard({ kind, reduction }: { kind: Kind; reduction: Reduction }) {
  const { t } = useTranslation();
  const n = reduction.value;
  return (
    <View
      style={styles.card}
      accessible
      accessibilityLabel={t('numerology.a11y', {
        name: t(`numerology.${kind}.english`),
        value: n,
        planet: t(`numerology.numbers.${n}.planet`),
      })}
    >
      <View style={styles.head}>
        <View style={styles.medallion}>
          <Gradient colors={[colors.indigo, colors.navy]} angle={160} />
          <SerifText size={34} color="gold" style={styles.digit}>
            {String(n)}
          </SerifText>
        </View>
        <View style={styles.flex}>
          <AppText size={12.5} weight="bold" color="goldText">
            {t(`numerology.${kind}.english`)}
          </AppText>
          <SerifText size={24}>{t(`numerology.${kind}.hindi`)}</SerifText>
          <AppText size={12.5} color="inkMuted">
            {t(`numerology.${kind}.basis`)}
          </AppText>
        </View>
      </View>

      <AppText size={14} color="ink">
        {t(`numerology.${kind}.description`)}
      </AppText>

      <View style={styles.trait}>
        <Ionicons name="planet-outline" size={18} color={colors.goldText} />
        <View style={styles.flex}>
          <AppText size={13.5} weight="bold">
            {t('numerology.ruledBy', { planet: t(`numerology.numbers.${n}.planet`) })}
          </AppText>
          <AppText size={13} color="inkMuted">
            {t(`numerology.numbers.${n}.traits`)}
          </AppText>
        </View>
      </View>

      <View style={styles.working}>
        <AppText size={12} color="textPast">
          {t('numerology.working')}
        </AppText>
        <AppText size={13} weight="bold" color="ink">
          {formatSteps(reduction)}
        </AppText>
      </View>
    </View>
  );
}

type Relation = keyof NumberRelations;

const RELATION_TONE: Record<Relation, StatusTone> = {
  friendly: 'exalted',
  enemy: 'enemy',
  neutral: 'shadow',
};

/** A small secondary card: Hindi name, English label and the numbers as chips. */
function RelationCard({
  relation,
  numbers,
}: {
  relation: Relation;
  numbers: readonly NumerologyNumber[];
}) {
  const { t } = useTranslation();
  const tone = statusTones[RELATION_TONE[relation]];
  const label = t(`numerology.relations.${relation}.english`);
  return (
    <View
      style={[styles.relation, { borderLeftColor: tone.fg }]}
      accessible
      accessibilityLabel={t('numerology.relations.a11y', {
        name: label,
        numbers: numbers.length ? numbers.join(', ') : t('numerology.relations.none'),
      })}
    >
      <View style={styles.relationHead}>
        <AppText size={14} weight="bold" style={{ color: tone.fg }}>
          {t(`numerology.relations.${relation}.hindi`)}
        </AppText>
        <AppText size={11.5} color="inkMuted">
          {label}
        </AppText>
      </View>
      {numbers.length ? (
        <View style={styles.chips}>
          {numbers.map((n) => (
            <View key={n} style={[styles.chip, { backgroundColor: tone.bg }]}>
              <AppText size={13.5} weight="bold" style={{ color: tone.fg }}>
                {String(n)}
              </AppText>
            </View>
          ))}
        </View>
      ) : (
        <AppText size={12.5} color="textPast">
          {t('numerology.relations.none')}
        </AppText>
      )}
    </View>
  );
}

/** Friendly, enemy and neutral numbers for the Mulank, below the two main cards. */
function MulankRelations({ mulank }: { mulank: NumerologyNumber }) {
  const relations = relationsFor(mulank);
  if (!relations) return null;
  return (
    <View style={styles.relations}>
      <RelationCard relation="friendly" numbers={relations.friendly} />
      <RelationCard relation="enemy" numbers={relations.enemy} />
      <RelationCard relation="neutral" numbers={relations.neutral} />
    </View>
  );
}

/**
 * Mulank and Bhagyank, worked out on the device from the birth date. They follow `birthDate`,
 * so new birth details give new numbers; a missing or invalid date shows a note instead.
 */
export function NumerologySection({ birthDate }: { birthDate: string | null | undefined }) {
  const { t } = useTranslation();
  const numbers = useMemo(() => numerologyFor(birthDate), [birthDate]);
  return (
    <View style={styles.section}>
      <View>
        <SerifText size={22} accessibilityRole="header">
          {t('numerology.title')}
        </SerifText>
        <AppText size={13.5} color="inkMuted">
          {t('numerology.sub')}
        </AppText>
      </View>
      {numbers ? (
        <>
          <NumberCard kind="mulank" reduction={numbers.mulank} />
          <NumberCard kind="bhagyank" reduction={numbers.bhagyank} />
          <MulankRelations mulank={numbers.mulank.value} />
          <AppText size={12} color="textPast">
            {t('numerology.rule')}
          </AppText>
        </>
      ) : (
        <View style={[styles.card, styles.missing]}>
          <Ionicons name="calendar-outline" size={26} color={colors.goldText} />
          <AppText size={14} color="inkMuted" align="center">
            {t('numerology.noDate')}
          </AppText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  section: { gap: 14 },
  card: {
    borderRadius: 24,
    padding: 16,
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    boxShadow: '0 10px 26px rgba(16,21,43,0.07)',
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  medallion: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2,
    borderColor: colors.gold,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The serif's line height sits the digit low; pull it back to the middle.
  digit: { marginTop: 4 },
  trait: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: colors.goldWash,
  },
  working: {
    gap: 2,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.rowDivider,
  },
  relations: { gap: 8 },
  relation: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderLeftWidth: 3,
  },
  relationHead: { width: 108, gap: 1 },
  chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    minWidth: 30,
    height: 30,
    borderRadius: 15,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missing: { alignItems: 'center', paddingVertical: 24 },
});
