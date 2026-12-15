import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import type { PoojaBookingStatus } from '@/features/pooja/api';
import { cn } from '@/lib/utils';

const STATUS_STYLE: Record<PoojaBookingStatus, string> = {
  pendingPayment: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  advancePaid: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  fullyPaid: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  scheduled: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  completed: 'bg-muted text-foreground',
  cancelled: 'bg-muted text-muted-foreground',
  refunded: 'bg-destructive/10 text-destructive',
  expired: 'bg-muted text-muted-foreground',
};

export function PoojaStatusBadge({ status }: { status: PoojaBookingStatus }) {
  const { t } = useTranslation();
  return (
    <Badge variant="secondary" className={cn(STATUS_STYLE[status])}>
      {t(`pooja.status.${status}`)}
    </Badge>
  );
}
