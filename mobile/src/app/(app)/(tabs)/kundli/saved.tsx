import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Header } from '@/components/Header';
import { ListItem } from '@/components/ListItem';
import { ResourceList } from '@/components/ResourceList';
import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/StateViews';
import { useBirthProfiles } from '@/features/birth-profiles/api';
import { formatDisplayDate } from '@/lib/dates';

/** Saved Kundlis = the user's birth profiles. */
export default function SavedKundlisScreen() {
  const { t, i18n } = useTranslation();
  const query = useBirthProfiles();
  return (
    <Screen scroll={false} header={<Header title={t('kundli.savedTitle')} />}>
      <ResourceList
        query={query}
        empty={
          <EmptyState
            icon="planet-outline"
            title={t('kundli.noProfiles')}
            body={t('kundli.savedEmpty')}
          />
        }
        renderItem={(p) => (
          <ListItem
            icon="planet-outline"
            title={p.name}
            subtitle={`${p.label} · ${formatDisplayDate(p.birthDate, i18n.language)} · ${p.placeName}`}
            badge={p.isPrimary ? t('birthProfile.primaryBadge') : undefined}
            onPress={() => router.push({ pathname: '/kundli/[id]', params: { id: p.id } })}
          />
        )}
      />
    </Screen>
  );
}
