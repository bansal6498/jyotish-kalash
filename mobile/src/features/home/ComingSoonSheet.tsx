import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { showToast } from '@/components/Toast';
import { BottomSheet } from '@/features/astrology/kundli-form/BottomSheet';
import { useComingSoon } from '@/stores/comingSoon';

/** One sheet for every "Coming soon" tile (Home, Shop). Rendered once in the tabs layout. */
export function ComingSoonSheet() {
  const { t } = useTranslation();
  const open = useComingSoon((s) => s.open);
  const interested = useComingSoon((s) => s.interested);
  const close = useComingSoon((s) => s.close);
  const notify = useComingSoon((s) => s.notify);

  const already = open !== null && interested.includes(open.key);
  return (
    <BottomSheet
      visible={open !== null}
      title={t('home.soonSheet.title')}
      subtitle={open ? t('home.soonSheet.subtitle', { name: open.label }) : ''}
      onClose={close}
      confirmLabel={already ? t('home.soonSheet.onList') : t('home.soonSheet.notify')}
      confirmDisabled={already}
      onConfirm={() => {
        if (!open) return;
        notify(open.key);
        showToast(t('home.soonSheet.thanks', { name: open.label }));
      }}
    >
      <View style={styles.body}>
        <AppText color="inkMuted">{t('home.soonSheet.body')}</AppText>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ body: { paddingVertical: 4 } });
