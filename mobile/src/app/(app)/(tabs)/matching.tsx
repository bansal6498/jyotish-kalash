import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AddButton } from '@/components/AddButton';
import { Header } from '@/components/Header';
import { ListItem } from '@/components/ListItem';
import { ResourceList } from '@/components/ResourceList';
import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/StateViews';
import { useMatchHistory } from '@/features/astrology/api';
import { formatShortDate } from '@/lib/dates';

export default function MatchHistoryScreen() {
  const { t, i18n } = useTranslation();
  const query = useMatchHistory();
  const add = () => router.push('/matching/new');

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
        renderItem={(m) => (
          <ListItem
            icon="heart-outline"
            title={t('matching.listItem', { boy: m.boyName, girl: m.girlName })}
            subtitle={`${t('matching.score', { total: m.total, max: 36 })} · ${t(
              `matching.verdict.${m.verdict}`,
            )} · ${formatShortDate(m.createdAt.slice(0, 10), i18n.language)}`}
            onPress={() => router.push({ pathname: '/matching/[id]', params: { id: m.id } })}
          />
        )}
      />
    </Screen>
  );
}
