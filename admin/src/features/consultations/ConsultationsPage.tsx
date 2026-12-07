import type { ParseKeys } from 'i18next';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { BookingsCalendar } from '@/features/consultations/BookingsCalendar';
import { BookingsTable } from '@/features/consultations/BookingsTable';
import { RulesForm } from '@/features/consultations/RulesForm';
import { ScheduleEditor } from '@/features/consultations/ScheduleEditor';
import { TypesEditor } from '@/features/consultations/TypesEditor';

const TABS = ['bookings', 'calendar', 'schedule', 'types', 'rules'] as const;
type Tab = (typeof TABS)[number];

const TAB_LABEL: Record<Tab, ParseKeys> = {
  bookings: 'consultations.tabs.bookings',
  calendar: 'consultations.tabs.calendar',
  schedule: 'consultations.tabs.schedule',
  types: 'consultations.tabs.types',
  rules: 'consultations.tabs.rules',
};

function isTab(value: string | null): value is Tab {
  return (TABS as readonly (string | null)[]).includes(value);
}

export function ConsultationsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab');
  const tab: Tab = isTab(tabParam) ? tabParam : 'bookings';

  return (
    <>
      <PageHeader title={t('consultations.title')} description={t('consultations.description')} />
      <nav
        aria-label={t('consultations.title')}
        className="mb-4 flex flex-wrap gap-1 border-b pb-2"
      >
        {TABS.map((value) => (
          <Button
            key={value}
            variant={value === tab ? 'secondary' : 'ghost'}
            size="sm"
            aria-current={value === tab ? 'page' : undefined}
            onClick={() => {
              setParams({ tab: value });
            }}
          >
            {t(TAB_LABEL[value])}
          </Button>
        ))}
      </nav>
      {tab === 'bookings' && <BookingsTable />}
      {tab === 'calendar' && <BookingsCalendar />}
      {tab === 'schedule' && <ScheduleEditor />}
      {tab === 'types' && <TypesEditor />}
      {tab === 'rules' && <RulesForm />}
    </>
  );
}
