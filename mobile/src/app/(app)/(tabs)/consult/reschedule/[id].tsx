import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { showToast } from '@/components/Toast';
import { useBooking, useRescheduleBooking, useSlots } from '@/features/consultations/api';
import { formatDateTime } from '@/features/consultations/format';
import { SlotPicker } from '@/features/consultations/ui';
import { ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { colors } from '@/theme';

export default function RescheduleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const booking = useBooking(id);
  const slots = useSlots(booking.data?.type.id);
  const reschedule = useRescheduleBooking(id);
  const [startAt, setStartAt] = useState<string | null>(null);
  const header = <NavyHeader title={t('consult.rescheduleTitle')} />;

  if (booking.data === undefined || slots.data === undefined) {
    const error = booking.error ?? slots.error;
    return (
      <Screen header={header} scroll={false} edges={[]}>
        {error ? (
          <ErrorState
            message={errorMessage(error, t)}
            onRetry={() => void (booking.isError ? booking.refetch() : slots.refetch())}
          />
        ) : (
          <LoadingState />
        )}
      </Screen>
    );
  }

  const current = booking.data;
  // The current time is still the user's own; offering it again would be a no-op.
  const days = slots.data.map((d) => ({
    ...d,
    slots: d.slots.filter((s) => s.startAt !== current.startAt),
  }));

  const submit = () => {
    if (!startAt) return;
    reschedule.mutate(startAt, {
      onSuccess: () => {
        showToast(t('consult.rescheduled'));
        router.back();
      },
      onError: (error) => {
        showToast(errorMessage(error, t), 'error');
        if (error instanceof ApiError && error.code === 'consultation.slot_unavailable') {
          setStartAt(null);
          void slots.refetch();
        }
      },
    });
  };

  return (
    <Screen
      header={header}
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      refreshing={slots.isRefetching}
      onRefresh={() => void slots.refetch()}
      footer={
        <Button
          title={t('consult.confirmReschedule')}
          disabled={!startAt || !current.canReschedule}
          loading={reschedule.isPending}
          onPress={submit}
        />
      }
    >
      <View style={styles.body}>
        <View style={styles.current}>
          <AppText size={13} color="inkMuted">
            {t('consult.currentTime')}
          </AppText>
          <AppText weight="bold" color="ink">
            {formatDateTime(current.startAt, i18n.language)}
          </AppText>
          <AppText size={12} color="inkMuted">
            {t('consult.reschedulesLeft', { count: current.reschedulesLeft })}
          </AppText>
        </View>
        <SlotPicker days={days} value={startAt} onChange={setStartAt} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16 },
  current: {
    gap: 2,
    padding: 14,
    borderRadius: 18,
    backgroundColor: colors.goldWash,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.35)',
  },
});
