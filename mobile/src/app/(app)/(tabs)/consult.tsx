import { useTranslation } from 'react-i18next';
import { Header } from '@/components/Header';
import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/StateViews';

// Placeholder until its sub-phase.
export default function ConsultScreen() {
  const { t } = useTranslation();
  return (
    <Screen edges={['top']} header={<Header title={t('placeholder.consultTitle')} back={false} />}>
      <EmptyState
        icon="videocam-outline"
        title={t('common.comingSoon')}
        body={t('placeholder.consultBody')}
      />
    </Screen>
  );
}
