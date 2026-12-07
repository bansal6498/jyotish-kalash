import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { IconButton } from '@/components/IconButton';
import { ListItem } from '@/components/ListItem';
import { ResourceList } from '@/components/ResourceList';
import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/StateViews';
import { useBirthProfiles } from '@/features/birth-profiles/api';
import { useConfirmDeleteBirthProfile } from '@/features/birth-profiles/useConfirmDeleteBirthProfile';
import { formatDisplayDate } from '@/lib/dates';
import { colors } from '@/theme';

/** Saved Kundlis = the user's birth profiles. */
export default function SavedKundlisScreen() {
  const { t, i18n } = useTranslation();
  const query = useBirthProfiles();
  const remove = useConfirmDeleteBirthProfile();
  return (
    <Screen
      headerOverlap={NAVY_HEADER_RADIUS}
      scroll={false}
      edges={[]}
      header={<NavyHeader title={t('kundli.savedTitle')} subtitle={t('kundli.savedSubtitle')} />}
    >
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
            subtitle={`${formatDisplayDate(p.birthDate, i18n.language)} · ${p.placeName}`}
            badge={p.isPrimary ? t('birthProfile.primaryBadge') : undefined}
            onPress={() => router.push({ pathname: '/kundli/[id]', params: { id: p.id } })}
            actions={
              <>
                <IconButton
                  icon="create-outline"
                  label={t('kundli.editNamed', { name: p.name })}
                  onPress={() =>
                    router.push({ pathname: '/kundli/edit/[id]', params: { id: p.id } })
                  }
                />
                <IconButton
                  icon="trash-outline"
                  color={colors.error}
                  label={t('kundli.deleteNamed', { name: p.name })}
                  disabled={remove.isPending}
                  onPress={() => remove.confirm(p)}
                />
              </>
            }
          />
        )}
      />
    </Screen>
  );
}
