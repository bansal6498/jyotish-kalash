import { CalendarClock, IndianRupee, Package, Wallet, type LucideIcon } from 'lucide-react';
import type { ParseKeys } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PageHeader } from '@/components/common/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAdmin } from '@/features/auth/authContext';
import { formatRupees } from '@/features/consultations/api';
import { usePaymentSummary } from '@/features/payments/api';
import { useOrders } from '@/features/shop/api';
import { currentLocale } from '@/i18n';

interface Stat {
  label: ParseKeys;
  hint: string;
  icon: LucideIcon;
  /** Formatted value; null shows a dash. */
  value: string | null;
  to?: string;
}

function StatCard({ label, hint, icon: Icon, value, to }: Stat) {
  const { t } = useTranslation();
  const body = (
    <Card className={to ? 'transition-colors hover:bg-muted/40' : undefined}>
      <CardHeader>
        <CardDescription className="flex items-center gap-2">
          <Icon className="size-4" />
          {t(label)}
        </CardDescription>
        <CardTitle
          className={value === null ? 'text-3xl text-muted-foreground/60' : 'text-3xl tabular-nums'}
        >
          {value ?? '—'}
        </CardTitle>
      </CardHeader>
      <CardContent className="text-xs text-muted-foreground">{hint}</CardContent>
    </Card>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

export function DashboardPage() {
  const { t } = useTranslation();
  const admin = useAdmin();
  const summary = usePaymentSummary();
  // Paid orders waiting to be packed.
  const toPack = useOrders({ status: 'paid', search: '', page: 1 });
  const locale = currentLocale();
  const money = (paise: number | undefined) =>
    paise === undefined ? null : formatRupees(paise, locale);

  // Bookings are wired up with notifications (1.8).
  const stats: Stat[] = [
    {
      label: 'dashboard.revenueToday',
      hint: summary.data
        ? t('dashboard.revenueTodayHint', { count: summary.data.today.paymentCount })
        : t('dashboard.loading'),
      icon: IndianRupee,
      value: money(summary.data?.today.netPaise),
      to: '/payments',
    },
    {
      label: 'dashboard.revenueMonth',
      hint: summary.data
        ? t('dashboard.revenueMonthHint', {
            received: formatRupees(summary.data.thisMonth.capturedPaise, locale),
            refunded: formatRupees(summary.data.thisMonth.refundedPaise, locale),
          })
        : t('dashboard.loading'),
      icon: Wallet,
      value: money(summary.data?.thisMonth.netPaise),
      to: '/payments',
    },
    {
      label: 'dashboard.todaysBookings',
      hint: t('dashboard.todaysBookingsHint'),
      icon: CalendarClock,
      value: null,
    },
    {
      label: 'dashboard.pendingOrders',
      hint: t('dashboard.pendingOrdersHint'),
      icon: Package,
      value: toPack.data ? String(toPack.data.totalCount) : null,
      to: '/shop?status=paid',
    },
  ];

  return (
    <>
      <PageHeader
        title={t('dashboard.title')}
        description={t('dashboard.welcome', { name: admin.name })}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <StatCard key={stat.label} {...stat} />
        ))}
      </div>
    </>
  );
}
