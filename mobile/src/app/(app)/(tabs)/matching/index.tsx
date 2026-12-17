import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { AppText } from '@/components/AppText';
import { ResourceList } from '@/components/ResourceList';
import { Screen } from '@/components/Screen';
import { useMatchHistory } from '@/features/astrology/api';
import { MatchCard } from '@/features/astrology/matching/MatchCard';
import { MatchEmptyState } from '@/features/astrology/matching/MatchEmptyState';
import type { MatchListItem } from '@/features/astrology/types';
import { useConfirmDeleteMatch } from '@/features/astrology/useConfirmDeleteMatch';
import { SerifText } from '@/features/home/ui';
import { useSignedIn } from '@/stores/session';
import { useFavouriteMatches } from '@/stores/favouriteMatches';
import { colors } from '@/theme';

export default function MatchHistoryScreen() {
  const { t } = useTranslation();
  const query = useMatchHistory();
  const remove = useConfirmDeleteMatch();
  const signedIn = useSignedIn();
  const favourites = useFavouriteMatches((s) => s.ids);
  const toggleFavourite = useFavouriteMatches((s) => s.toggle);
  const add = () => router.push('/matching/new');

  // Favourites first; otherwise the API's order (newest first).
  const favouritesFirst = useCallback(
    (items: MatchListItem[]) => [
      ...items.filter((m) => favourites.includes(m.id)),
      ...items.filter((m) => !favourites.includes(m.id)),
    ],
    [favourites],
  );

  const count = query.data?.length ?? 0;

  return (
    <Screen
      headerOverlap={NAVY_HEADER_RADIUS}
      scroll={false}
      edges={[]}
      header={
        <NavyHeader title={t('matching.title')} subtitle={t('matching.subtitle')} back={false} />
      }
    >
      {!signedIn ? (
        // Guests have no saved matches.
        <MatchEmptyState note={t('guest.matchNotSaved')} onAdd={add} />
      ) : (
        <ResourceList
          query={query}
          select={favouritesFirst}
          gap={14}
          contentContainerStyle={styles.list}
          header={
            <View>
              <Pressable
                accessibilityRole="button"
                onPress={add}
                style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
              >
                <Ionicons name="add" size={20} color={colors.night} />
                <AppText size={15} weight="bold" color="night">
                  {t('matching.newMatch')}
                </AppText>
              </Pressable>
              <View style={styles.listHead}>
                <SerifText size={22} accessibilityRole="header" style={styles.flex}>
                  {t('matching.savedTitle')}
                </SerifText>
                <View style={styles.count}>
                  <AppText size={13} weight="bold" color="goldDeep">
                    {String(count)}
                  </AppText>
                </View>
              </View>
            </View>
          }
          empty={<MatchEmptyState onAdd={add} />}
          renderItem={(m) => (
            <MatchCard
              item={m}
              favourite={favourites.includes(m.id)}
              deleting={remove.isPending}
              onOpen={() => router.push({ pathname: '/matching/[id]', params: { id: m.id } })}
              onToggleFavourite={() => toggleFavourite(m.id)}
              onEdit={() => router.push({ pathname: '/matching/edit/[id]', params: { id: m.id } })}
              onDelete={() => remove.confirm(m.id)}
            />
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 20, paddingBottom: 28 },
  listHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  flex: { flex: 1 },
  pressed: { opacity: 0.75 },
  addButton: {
    minHeight: 50,
    borderRadius: 16,
    backgroundColor: colors.gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 20,
    boxShadow: '0 10px 22px rgba(214,174,104,0.35)',
  },
  count: {
    minWidth: 30,
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    backgroundColor: colors.goldWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
