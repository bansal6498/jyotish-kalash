import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import type { BookingStatus } from '@/features/consultations/api';
import { cn } from '@/lib/utils';

const STATUS_STYLE: Record<BookingStatus, string> = {
  pendingPayment: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  confirmed: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  completed: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  cancelled: 'bg-muted text-muted-foreground',
  noShow: 'bg-destructive/10 text-destructive',
  expired: 'bg-muted text-muted-foreground',
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const { t } = useTranslation();
  return (
    <Badge variant="secondary" className={cn(STATUS_STYLE[status])}>
      {t(`consultations.status.${status}`)}
    </Badge>
  );
}
