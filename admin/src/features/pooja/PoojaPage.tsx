import type { ParseKeys } from 'i18next';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { BookingsTable } from '@/features/pooja/BookingsTable';
import { CatalogueList } from '@/features/pooja/CatalogueList';

const TABS = ['awaiting', 'schedule', 'all', 'catalogue'] as const;
type Tab = (typeof TABS)[number];

const TAB_LABEL: Record<Tab, ParseKeys> = {
  awaiting: 'pooja.tabs.awaiting',
  schedule: 'pooja.tabs.schedule',
  all: 'pooja.tabs.all',
  catalogue: 'pooja.tabs.catalogue',
};

function isTab(value: string | null): value is Tab {
  return (TABS as readonly (string | null)[]).includes(value);
}

/** Poojas: bookings waiting for a muhurat date, the schedule by date, all bookings, and the catalogue. */
export function PoojaPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab');
  const tab: Tab = isTab(tabParam) ? tabParam : 'awaiting';

  return (
    <>
      <PageHeader title={t('pooja.title')} description={t('pooja.description')} />
      <nav aria-label={t('pooja.title')} className="mb-4 flex flex-wrap gap-1 border-b pb-2">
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
      {tab === 'awaiting' && <BookingsTable key="awaiting" view="awaitingDate" />}
      {tab === 'schedule' && <BookingsTable key="schedule" view="schedule" />}
      {tab === 'all' && <BookingsTable key="all" view="" />}
      {tab === 'catalogue' && <CatalogueList />}
    </>
  );
}
