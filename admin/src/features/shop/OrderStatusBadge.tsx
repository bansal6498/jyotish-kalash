import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import type { ShopOrderStatus } from '@/features/shop/api';
import { cn } from '@/lib/utils';

const STATUS_STYLE: Record<ShopOrderStatus, string> = {
  pendingPayment: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  paid: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  packed: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  shipped: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  delivered: 'bg-muted text-foreground',
  expired: 'bg-muted text-muted-foreground',
  cancelled: 'bg-muted text-muted-foreground',
  refunded: 'bg-destructive/10 text-destructive',
};

export function OrderStatusBadge({ status }: { status: ShopOrderStatus }) {
  const { t } = useTranslation();
  return (
    <Badge variant="secondary" className={cn(STATUS_STYLE[status])}>
      {t(`shop.status.${status}`)}
    </Badge>
  );
}
