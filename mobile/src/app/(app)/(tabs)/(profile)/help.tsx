import { Linking, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/AppText';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { ListItem } from '@/components/ListItem';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { showToast } from '@/components/Toast';
import { useAppConfig, whatsAppUrl } from '@/features/app-config/api';
import { formatIndianMobile } from '@/features/auth/phoneNumber';
import { errorMessage } from '@/lib/errors';
import { colors, radius } from '@/theme';

/** Profile → Help: support contact and policy links, edited by the owner in the admin panel (Settings). */
export default function HelpScreen() {
  const { t } = useTranslation();
  const config = useAppConfig();

  const open = (url: string) => {
    Linking.openURL(url).catch(() => {
      showToast(t('help.cannotOpen'), 'error');
    });
  };

  const support = config.data?.support;
  const links = config.data?.links;
  const hasContact = !!(support?.phone ?? support?.whatsApp ?? support?.email);
  const hasLinks = !!(links?.website ?? links?.privacyPolicy ?? links?.terms);

  return (
    <Screen
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      header={<NavyHeader title={t('nav.help')} />}
      refreshing={config.isRefetching}
      onRefresh={() => void config.refetch()}
    >
      {config.isPending ? (
        <LoadingState />
      ) : !config.data ? (
        <ErrorState message={errorMessage(config.error, t)} onRetry={() => void config.refetch()} />
      ) : (
        <>
          <AppText color="textMuted">{t('help.intro')}</AppText>

          <AppText variant="label" color="textMuted">
            {t('help.contact')}
          </AppText>
          {hasContact && support ? (
            <View style={styles.list}>
              {support.phone && (
                <ListItem
                  icon="call-outline"
                  title={t('help.call')}
                  subtitle={formatIndianMobile(support.phone)}
                  onPress={() => {
                    open(`tel:${support.phone ?? ''}`);
                  }}
                />
              )}
              {support.whatsApp && (
                <ListItem
                  icon="logo-whatsapp"
                  title={t('help.whatsApp')}
                  subtitle={formatIndianMobile(support.whatsApp)}
                  onPress={() => {
                    open(whatsAppUrl(support.whatsApp ?? ''));
                  }}
                />
              )}
              {support.email && (
                <ListItem
                  icon="mail-outline"
                  title={t('help.email')}
                  subtitle={support.email}
                  onPress={() => {
                    open(`mailto:${support.email ?? ''}`);
                  }}
                />
              )}
            </View>
          ) : (
            <AppText color="textMuted">{t('help.noContact')}</AppText>
          )}

          {hasLinks && links && (
            <>
              <AppText variant="label" color="textMuted">
                {t('help.more')}
              </AppText>
              <View style={styles.list}>
                {links.website && (
                  <ListItem
                    icon="globe-outline"
                    title={t('help.website')}
                    onPress={() => {
                      open(links.website ?? '');
                    }}
                  />
                )}
                {links.privacyPolicy && (
                  <ListItem
                    icon="shield-checkmark-outline"
                    title={t('help.privacyPolicy')}
                    onPress={() => {
                      open(links.privacyPolicy ?? '');
                    }}
                  />
                )}
                {links.terms && (
                  <ListItem
                    icon="document-text-outline"
                    title={t('help.terms')}
                    onPress={() => {
                      open(links.terms ?? '');
                    }}
                  />
                )}
              </View>
            </>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    gap: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
});
