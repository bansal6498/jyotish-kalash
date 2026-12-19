import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { CheckboxRow } from '@/components/CheckboxRow';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { ListItem } from '@/components/ListItem';
import { Screen } from '@/components/Screen';
import { showToast } from '@/components/Toast';
import { openItemsFrom, useDeleteAccount, type OpenItem } from '@/features/account/deletion';
import { showAlert } from '@/lib/alert';
import { errorMessage } from '@/lib/errors';
import { colors, radius, spacing } from '@/theme';

const ITEM_ICONS = {
  consultation: 'videocam-outline',
  shopOrder: 'bag-handle-outline',
  pooja: 'flame-outline',
} as const;

function openItem(item: OpenItem) {
  if (item.type === 'consultation') {
    router.push({ pathname: '/consult/[id]', params: { id: item.id } });
  } else if (item.type === 'shopOrder') {
    router.push({ pathname: '/shop/orders/[id]', params: { id: item.id } });
  } else {
    router.push({ pathname: '/pooja/bookings/[id]', params: { id: item.id } });
  }
}

/** Deletes the account (Play policy: in-app deletion). Refused while a paid item is still open. */
export default function DeleteAccountScreen() {
  const { t } = useTranslation();
  const deletion = useDeleteAccount();
  const [understood, setUnderstood] = useState(false);
  const [openItems, setOpenItems] = useState<OpenItem[] | null>(null);

  const remove = () =>
    deletion.mutate(undefined, {
      onSuccess: () => showToast(t('deleteAccount.done')),
      onError: (error) => {
        const items = openItemsFrom(error);
        if (items) setOpenItems(items);
        else showToast(errorMessage(error, t), 'error');
      },
    });

  const confirm = () =>
    showAlert(t('deleteAccount.confirmTitle'), t('deleteAccount.confirmMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('deleteAccount.confirmButton'), style: 'destructive', onPress: remove },
    ]);

  return (
    <Screen
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      header={<NavyHeader title={t('deleteAccount.title')} />}
    >
      <AppText>{t('deleteAccount.intro')}</AppText>

      <Card>
        <AppText variant="label" weight="bold">
          {t('deleteAccount.removedTitle')}
        </AppText>
        <AppText color="textMuted">{t('deleteAccount.removed')}</AppText>
        <AppText variant="label" weight="bold" style={styles.gap}>
          {t('deleteAccount.keptTitle')}
        </AppText>
        <AppText color="textMuted">{t('deleteAccount.kept')}</AppText>
      </Card>

      {openItems && (
        <View accessibilityLiveRegion="polite" style={styles.openItems}>
          <AppText variant="label" weight="bold" color="error">
            {t('deleteAccount.openItemsTitle')}
          </AppText>
          <AppText color="textMuted">{t('deleteAccount.openItems')}</AppText>
          <View style={styles.list}>
            {openItems.map((item) => (
              <ListItem
                key={`${item.type}-${item.id}`}
                icon={ITEM_ICONS[item.type]}
                title={t(`deleteAccount.itemType.${item.type}`)}
                subtitle={item.number}
                onPress={() => openItem(item)}
              />
            ))}
          </View>
        </View>
      )}

      <CheckboxRow
        label={t('deleteAccount.understand')}
        value={understood}
        onChange={setUnderstood}
        disabled={deletion.isPending}
      />
      <Button
        title={t('deleteAccount.button')}
        variant="danger"
        disabled={!understood}
        loading={deletion.isPending}
        onPress={confirm}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { marginTop: spacing.sm },
  openItems: { gap: spacing.sm },
  list: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
});
