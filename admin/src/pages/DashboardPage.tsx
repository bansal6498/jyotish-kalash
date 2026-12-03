import { CalendarClock, IndianRupee, Package, type LucideIcon } from 'lucide-react';
import type { ParseKeys } from 'i18next';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/common/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAdmin } from '@/features/auth/authContext';

interface Stat {
  label: ParseKeys;
  hint: ParseKeys;
  icon: LucideIcon;
}

// Placeholder cards; the numbers are wired up with consultations (1.6), payments (1.7) and the shop (1.9).
const STATS: readonly Stat[] = [
  { label: 'dashboard.todaysBookings', hint: 'dashboard.todaysBookingsHint', icon: CalendarClock },
  { label: 'dashboard.pendingOrders', hint: 'dashboard.pendingOrdersHint', icon: Package },
  { label: 'dashboard.revenueToday', hint: 'dashboard.revenueTodayHint', icon: IndianRupee },
];

export function DashboardPage() {
  const { t } = useTranslation();
  const admin = useAdmin();

  return (
    <>
      <PageHeader
        title={t('dashboard.title')}
        description={t('dashboard.welcome', { name: admin.name })}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {STATS.map(({ label, hint, icon: Icon }) => (
          <Card key={label}>
            <CardHeader>
              <CardDescription className="flex items-center gap-2">
                <Icon className="size-4" />
                {t(label)}
              </CardDescription>
              <CardTitle className="text-3xl text-muted-foreground/60">—</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">{t(hint)}</CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
