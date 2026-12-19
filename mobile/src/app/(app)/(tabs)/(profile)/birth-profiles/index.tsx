import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { NAVY_HEADER_RADIUS, NavyHeader, NavyIconButton } from '@/components/NavyHeader';
import { ListItem } from '@/components/ListItem';
import { ResourceList } from '@/components/ResourceList';
import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/StateViews';
import { MAX_BIRTH_PROFILES, useBirthProfiles } from '@/features/birth-profiles/api';
import { formatDisplayDate } from '@/lib/dates';

export default function BirthProfilesScreen() {
  const { t, i18n } = useTranslation();
  const query = useBirthProfiles();
  const atLimit = (query.data?.length ?? 0) >= MAX_BIRTH_PROFILES;
  const add = () => router.push('/birth-profiles/new');

  return (
    <Screen
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      scroll={false}
      header={
        <NavyHeader
          title={t('nav.birthProfiles')}
          right={
            <NavyIconButton
              icon="add"
              label={t('nav.addBirthProfile')}
              onPress={add}
              disabled={atLimit}
            />
          }
        />
      }
    >
      <ResourceList
        query={query}
        footerNote={
          atLimit ? t('birthProfile.limitReached', { max: MAX_BIRTH_PROFILES }) : undefined
        }
        empty={
          <EmptyState
            icon="people-outline"
            title={t('birthProfile.empty')}
            body={t('birthProfile.emptyHint')}
            actionLabel={t('nav.addBirthProfile')}
            onAction={add}
          />
        }
        renderItem={(p) => (
          <ListItem
            icon="person-outline"
            title={p.name}
            subtitle={`${formatDisplayDate(p.birthDate, i18n.language)} · ${p.placeName}`}
            badge={p.isPrimary ? t('birthProfile.primaryBadge') : undefined}
            onPress={() => router.push({ pathname: '/birth-profiles/[id]', params: { id: p.id } })}
          />
        )}
      />
    </Screen>
  );
}
