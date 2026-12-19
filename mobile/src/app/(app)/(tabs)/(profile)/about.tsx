import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { BrandLogo } from '@/components/BrandLogo';
import { Card } from '@/components/Card';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { useHealth } from '@/features/health/api';
import { appVersion, env } from '@/lib/env';
import { spacing } from '@/theme';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <AppText color="textMuted">{label}</AppText>
      <AppText style={styles.value}>{value}</AppText>
    </View>
  );
}

export default function AboutScreen() {
  const { t } = useTranslation();
  const health = useHealth();
  const server = health.data
    ? t('about.serverOk', { version: health.data.version })
    : health.isError
      ? t('about.serverDown')
      : t('common.loading');

  return (
    <Screen
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      header={<NavyHeader title={t('nav.about')} />}
    >
      <Card>
        <BrandLogo height={96} style={styles.logo} />
        <AppText variant="heading" align="center">
          {t('common.appName')}
        </AppText>
        <Row label={t('about.version')} value={appVersion} />
        <Row label={t('about.environment')} value={env.appEnv} />
        <Row label={t('about.server')} value={server} />
      </Card>
      <Card>
        <AppText variant="heading">{t('about.credits')}</AppText>
        <AppText color="textMuted">{t('about.geonames')}</AppText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  logo: { alignSelf: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  value: { flexShrink: 1, textAlign: 'right' },
});
