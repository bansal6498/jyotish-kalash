import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import type { PaymentStatus, RefundStatus } from '@/features/payments/api';
import { cn } from '@/lib/utils';

const STATUS_STYLE: Record<PaymentStatus, string> = {
  created: 'bg-muted text-muted-foreground',
  authorized: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  captured: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  failed: 'bg-destructive/10 text-destructive',
  refunded: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  partiallyRefunded: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
};

const REFUND_STYLE: Record<RefundStatus, string> = {
  pending: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  processed: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  failed: 'bg-destructive/10 text-destructive',
};

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const { t } = useTranslation();
  return (
    <Badge variant="secondary" className={cn(STATUS_STYLE[status])}>
      {t(`payments.status.${status}`)}
    </Badge>
  );
}

export function RefundStatusBadge({ status }: { status: RefundStatus }) {
  const { t } = useTranslation();
  return (
    <Badge variant="secondary" className={cn(REFUND_STYLE[status])}>
      {t(`payments.refundStatus.${status}`)}
    </Badge>
  );
}
