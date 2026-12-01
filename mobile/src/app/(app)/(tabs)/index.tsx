import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { useMe } from '@/features/me/api';
import { colors, spacing } from '@/theme';

function greetingKey(hour: number) {
  if (hour < 12) return 'home.greetingMorning' as const;
  if (hour < 17) return 'home.greetingAfternoon' as const;
  return 'home.greetingEvening' as const;
}

function PlaceholderCard({
  icon,
  title,
  body,
  onPress,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  body: string;
  onPress?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Card onPress={onPress} accessibilityLabel={title}>
      <View style={styles.cardTitle}>
        <Ionicons name={icon} size={22} color={colors.primary} />
        <AppText variant="heading" style={styles.flex}>
          {title}
        </AppText>
        <AppText variant="caption" color="secondary">
          {t('common.comingSoon')}
        </AppText>
      </View>
      <AppText color="textMuted">{body}</AppText>
    </Card>
  );
}

export default function HomeScreen() {
  const { t } = useTranslation();
  const me = useMe();
  const firstName = me.data?.name?.split(' ')[0];

  return (
    <Screen edges={['top']} refreshing={me.isRefetching} onRefresh={() => void me.refetch()}>
      <AppText variant="title">
        {firstName
          ? t(greetingKey(new Date().getHours()), { name: firstName })
          : t('home.greetingNoName')}
      </AppText>

      <PlaceholderCard
        icon="sunny-outline"
        title={t('home.panchangTitle')}
        body={t('home.panchangBody')}
      />
      <PlaceholderCard
        icon="star-outline"
        title={t('home.horoscopeTitle')}
        body={t('home.horoscopeBody')}
      />

      <Card tone="primary">
        <AppText variant="heading" color="secondary">
          {t('home.consultTitle')}
        </AppText>
        <AppText>{t('home.consultBody')}</AppText>
        <Button title={t('home.consultCta')} onPress={() => router.navigate('/consult')} />
      </Card>

      <PlaceholderCard
        icon="planet-outline"
        title={t('home.kundliTitle')}
        body={t('home.kundliBody')}
        onPress={() => router.navigate('/kundli')}
      />

      <View style={styles.tiles}>
        <Card
          style={styles.tile}
          onPress={() => router.navigate('/shop')}
          accessibilityLabel={t('home.shopTile')}
        >
          <Ionicons name="diamond-outline" size={28} color={colors.primary} />
          <AppText variant="heading">{t('home.shopTile')}</AppText>
          <AppText variant="caption" color="textMuted">
            {t('home.shopTileBody')}
          </AppText>
        </Card>
        <Card style={styles.tile} accessibilityLabel={t('home.poojaTile')}>
          <Ionicons name="flame-outline" size={28} color={colors.primary} />
          <AppText variant="heading">{t('home.poojaTile')}</AppText>
          <AppText variant="caption" color="textMuted">
            {t('home.poojaTileBody')}
          </AppText>
          <AppText variant="caption" color="secondary">
            {t('common.comingSoon')}
          </AppText>
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  cardTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tiles: { flexDirection: 'row', gap: spacing.md },
  tile: { flex: 1 },
});
