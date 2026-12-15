import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { useLanguage } from '@/components/useLanguage';
import { useAppConfig } from '@/features/app-config/api';
import { gateFor } from '@/features/app-config/gate';
import { appVersion } from '@/lib/env';
import { colors, spacing } from '@/theme';

const MAINTENANCE_RECHECK_MS = 60_000;
/**
 * Covers the whole app when GET /app-config asks for a newer build (minAppVersion) or reports
 * maintenance. Anything else, including a failed config request, lets the app run as usual.
 */
export function AppGate() {
  const { t } = useTranslation();
  const language = useLanguage();
  const config = useAppConfig();
  const gate = gateFor(config.data, language, Platform.OS, appVersion);
  const maintenance = gate?.kind === 'maintenance';
  const { refetch } = config;

  // During maintenance, check again every minute so the app opens by itself when it ends.
  useEffect(() => {
    if (!maintenance) return;
    const timer = setInterval(() => void refetch(), MAINTENANCE_RECHECK_MS);
    return () => clearInterval(timer);
  }, [maintenance, refetch]);

  if (!gate) return null;
  const update = gate.kind === 'update';
  const storeUrl = gate.kind === 'update' ? gate.storeUrl : null;
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <SafeAreaView style={styles.root}>
        <Ionicons
          name={update ? 'cloud-download-outline' : 'construct-outline'}
          size={56}
          color={colors.gold}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
        <AppText variant="title" color="ivory" align="center" accessibilityRole="header">
          {t(update ? 'appGate.updateTitle' : 'appGate.maintenanceTitle')}
        </AppText>
        <AppText color="lavender" align="center">
          {gate.kind === 'update'
            ? t('appGate.updateMessage')
            : (gate.message ?? t('appGate.maintenanceMessage'))}
        </AppText>
        <View style={styles.action}>
          {storeUrl !== null && (
            <Button
              title={t('appGate.updateButton')}
              variant="gold"
              onPress={() => void Linking.openURL(storeUrl)}
            />
          )}
          {!update && (
            <Button
              title={t('common.retry')}
              variant="gold"
              loading={config.isFetching}
              onPress={() => void refetch()}
            />
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.night,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
  action: { alignSelf: 'stretch', marginTop: spacing.md },
});
