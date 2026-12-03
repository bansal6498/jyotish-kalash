import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Header } from '@/components/Header';
import { IconButton } from '@/components/IconButton';
import { Screen } from '@/components/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { MATCH_PREVIEW_ID, useLastMatchPreview, useMatch } from '@/features/astrology/api';
import { kootaValueLabel } from '@/features/astrology/labels';
import { ScoreRing } from '@/features/astrology/ScoreRing';
import type { MatchResult } from '@/features/astrology/types';
import { useConfirmDeleteMatch } from '@/features/astrology/useConfirmDeleteMatch';
import { errorMessage } from '@/lib/errors';
import { colors, radius, spacing } from '@/theme';

export default function MatchResultScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return id === MATCH_PREVIEW_ID ? <PreviewMatch /> : <SavedMatch id={id} />;
}

/** A guest's match: not saved, so no edit or delete. */
function PreviewMatch() {
  const { t } = useTranslation();
  const preview = useLastMatchPreview().data;
  const header = <Header title={t('matching.resultTitle')} />;
  if (!preview) {
    return (
      <Screen header={header} scroll={false}>
        <EmptyState icon="alert-circle-outline" title={t('errors.notFound')} />
      </Screen>
    );
  }
  return (
    <Screen header={header}>
      <MatchResultView result={preview.result} />
    </Screen>
  );
}

function SavedMatch({ id }: { id: string }) {
  const { t } = useTranslation();
  const query = useMatch(id);
  const remove = useConfirmDeleteMatch();
  const header = (
    <Header
      title={t('matching.resultTitle')}
      right={
        <View style={styles.actions}>
          <IconButton
            icon="create-outline"
            label={t('matching.edit')}
            onPress={() => router.push({ pathname: '/matching/edit/[id]', params: { id } })}
          />
          <IconButton
            icon="trash-outline"
            color={colors.error}
            label={t('matching.delete')}
            disabled={remove.isPending}
            onPress={() => remove.confirm(id, () => router.back())}
          />
        </View>
      }
    />
  );

  if (query.data === undefined) {
    return (
      <Screen header={header} scroll={false}>
        {query.isError ? (
          <ErrorState message={errorMessage(query.error, t)} onRetry={() => void query.refetch()} />
        ) : (
          <LoadingState />
        )}
      </Screen>
    );
  }

  return (
    <Screen header={header}>
      <MatchResultView result={query.data.result} />
    </Screen>
  );
}

function MatchResultView({ result }: { result: MatchResult }) {
  const { t } = useTranslation();
  const { boy, girl } = result;
  const score = t('matching.score', { total: result.total, max: result.max });
  const verdict = t(`matching.verdict.${result.verdict}`);
  const manglikKey =
    boy.manglik.isManglik && girl.manglik.isManglik
      ? 'matching.manglikBoth'
      : result.manglikMismatch
        ? 'matching.manglikMismatch'
        : 'matching.manglikNone';
  const status = (isManglik: boolean) =>
    isManglik ? t('kundli.manglikYes') : t('kundli.manglikNo');

  return (
    <>
      <View style={styles.header}>
        <AppText variant="heading" align="center">
          {t('matching.listItem', { boy: boy.name, girl: girl.name })}
        </AppText>
        <ScoreRing
          total={result.total}
          max={result.max}
          caption={t('matching.gunas')}
          label={`${score}, ${verdict}`}
        />
        <AppText variant="title" align="center">
          {verdict}
        </AppText>
        <AppText color="textMuted" align="center">
          {score}
        </AppText>
      </View>

      <View style={styles.section}>
        <AppText variant="heading" accessibilityRole="header">
          {t('matching.kootaTable')}
        </AppText>
        <View style={styles.table}>
          {result.kootas.map((k) => (
            <View
              key={k.koota}
              style={[styles.kootaRow, k.obtained === 0 && styles.kootaZero]}
              accessible
            >
              <View style={styles.kootaHead}>
                <AppText weight="bold" style={styles.flex}>
                  {t(`astro.koota.${k.koota}`)}
                </AppText>
                <AppText weight="bold" color={k.obtained === 0 ? 'error' : 'text'}>
                  {t('matching.pointsValue', { obtained: k.obtained, max: k.max })}
                </AppText>
              </View>
              <AppText variant="caption" color="textMuted">
                {t(`astro.kootaMeaning.${k.koota}`)}
              </AppText>
              <AppText variant="caption">
                {`${t('matching.boy')}: ${kootaValueLabel(t, k.koota, k.boyValue)} · ${t(
                  'matching.girl',
                )}: ${kootaValueLabel(t, k.koota, k.girlValue)}`}
              </AppText>
            </View>
          ))}
        </View>
      </View>

      <Card>
        <AppText variant="heading" accessibilityRole="header">
          {t('matching.doshas')}
        </AppText>
        {!result.nadiDosha && !result.bhakootDosha && <AppText>{t('matching.noDosha')}</AppText>}
        {result.nadiDosha && <AppText>{t('matching.nadiDosha')}</AppText>}
        {result.bhakootDosha && <AppText>{t('matching.bhakootDosha')}</AppText>}
        {result.cancellations.map((c) => (
          <AppText key={c.rule} color="success">
            {t('matching.cancelled', { rule: t(`matching.rule.${c.rule}`) })}
          </AppText>
        ))}
        <AppText variant="caption" color="textMuted">
          {t('matching.scoreNote')}
        </AppText>
      </Card>

      <Card>
        <AppText variant="heading" accessibilityRole="header">
          {t('matching.manglikTitle')}
        </AppText>
        <AppText>{t(manglikKey)}</AppText>
        <AppText variant="caption">
          {t('matching.personManglik', { name: boy.name, status: status(boy.manglik.isManglik) })}
        </AppText>
        <AppText variant="caption">
          {t('matching.personManglik', { name: girl.name, status: status(girl.manglik.isManglik) })}
        </AppText>
      </Card>

      <Card tone="primary">
        <AppText>{t('matching.consult')}</AppText>
        <Button
          title={t('home.consultCta')}
          variant="secondary"
          onPress={() => router.navigate('/consult')}
        />
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  actions: { flexDirection: 'row' },
  header: { gap: spacing.sm, alignItems: 'center' },
  section: { gap: spacing.sm },
  table: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  kootaRow: {
    gap: 2,
    padding: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  kootaZero: { backgroundColor: colors.errorSoft },
  kootaHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
