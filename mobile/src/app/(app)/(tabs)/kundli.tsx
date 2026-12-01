import { useTranslation } from 'react-i18next';
import { Header } from '@/components/Header';
import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/StateViews';

// Placeholder until its sub-phase.
export default function KundliScreen() {
  const { t } = useTranslation();
  return (
    <Screen edges={['top']} header={<Header title={t('placeholder.kundliTitle')} back={false} />}>
      <EmptyState
        icon="planet-outline"
        title={t('common.comingSoon')}
        body={t('placeholder.kundliBody')}
      />
    </Screen>
  );
}
