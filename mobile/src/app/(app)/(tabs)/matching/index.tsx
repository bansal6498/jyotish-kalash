import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AddButton } from '@/components/AddButton';
import { Header } from '@/components/Header';
import { IconButton } from '@/components/IconButton';
import { ListItem } from '@/components/ListItem';
import { ResourceList } from '@/components/ResourceList';
import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/StateViews';
import { useMatchHistory } from '@/features/astrology/api';
import { useConfirmDeleteMatch } from '@/features/astrology/useConfirmDeleteMatch';
import { formatShortDate } from '@/lib/dates';
import { useSignedIn } from '@/stores/session';
import { colors } from '@/theme';

export default function MatchHistoryScreen() {
  const { t, i18n } = useTranslation();
  const query = useMatchHistory();
  const remove = useConfirmDeleteMatch();
  const add = () => router.push('/matching/new');
  const signedIn = useSignedIn();

  return (
    <Screen
      scroll={false}
      edges={['top']}
      header={
        <Header
          title={t('matching.title')}
          back={false}
          right={<AddButton label={t('matching.newMatch')} onPress={add} />}
        />
      }
    >
      {!signedIn ? (
        // Guests have no saved matches.
        <EmptyState
          icon="heart-outline"
          title={t('matching.empty')}
          body={`${t('matching.emptyHint')} ${t('guest.matchNotSaved')}`}
          actionLabel={t('matching.newMatch')}
          onAction={add}
        />
      ) : (
        <ResourceList
          query={query}
          empty={
            <EmptyState
              icon="heart-outline"
              title={t('matching.empty')}
              body={t('matching.emptyHint')}
              actionLabel={t('matching.newMatch')}
              onAction={add}
            />
          }
          renderItem={(m) => {
            const names = t('matching.listItem', { boy: m.boyName, girl: m.girlName });
            return (
              <ListItem
                icon="heart-outline"
                title={names}
                subtitle={`${t('matching.score', { total: m.total, max: 36 })} · ${t(
                  `matching.verdict.${m.verdict}`,
                )} · ${formatShortDate(m.createdAt.slice(0, 10), i18n.language)}`}
                onPress={() => router.push({ pathname: '/matching/[id]', params: { id: m.id } })}
                actions={
                  <>
                    <IconButton
                      icon="create-outline"
                      label={t('matching.editNamed', { names })}
                      onPress={() =>
                        router.push({ pathname: '/matching/edit/[id]', params: { id: m.id } })
                      }
                    />
                    <IconButton
                      icon="trash-outline"
                      color={colors.error}
                      label={t('matching.deleteNamed', { names })}
                      disabled={remove.isPending}
                      onPress={() => remove.confirm(m.id)}
                    />
                  </>
                }
              />
            );
          }}
        />
      )}
    </Screen>
  );
}
