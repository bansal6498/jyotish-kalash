import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { useIsOnline } from '@/components/useIsOnline';

interface FormFooterProps {
  submitLabel: string;
  onSubmit: () => void;
  submitting: boolean;
  children?: ReactNode;
}

/** Save button that is disabled offline (writes need the server), plus optional extra actions. */
export function FormFooter({ submitLabel, onSubmit, submitting, children }: FormFooterProps) {
  const { t } = useTranslation();
  const online = useIsOnline();
  return (
    <>
      {!online && (
        <AppText variant="caption" color="warning" align="center">
          {t('offline.saveDisabled')}
        </AppText>
      )}
      <Button title={submitLabel} onPress={onSubmit} loading={submitting} disabled={!online} />
      {children}
    </>
  );
}
