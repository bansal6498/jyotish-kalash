import { Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Pagination } from '@/components/common/Pagination';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatRupees } from '@/features/consultations/api';
import { OrderDrawer } from '@/features/shop/OrderDrawer';
import { OrderStatusBadge } from '@/features/shop/OrderStatusBadge';
import {
  BOARD_STATUSES,
  SHOP_PAGE_SIZE,
  useOrders,
  type ShopOrderStatus,
} from '@/features/shop/api';
import { currentLocale } from '@/i18n';
import { formatDateTime } from '@/lib/format';
import { useDebouncedValue } from '@/lib/useDebouncedValue';

function isStatus(value: string | null): value is ShopOrderStatus {
  return (BOARD_STATUSES as readonly (string | null)[]).includes(value);
}

/** Orders by status (default: paid and waiting to be packed). */
export function OrdersBoard() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');
  const debounced = useDebouncedValue(search.trim());
  const statusParam = params.get('status');
  const status: ShopOrderStatus = isStatus(statusParam) ? statusParam : 'paid';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const selected = params.get('order');
  const locale = currentLocale();
  const orders = useOrders({ status, search: debounced, page });

  const update = (changes: Record<string, string | null>, resetPage = true) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        if (resetPage) next.delete('page');
        return next;
      },
      { replace: true },
    );
  };

  return (
    <Card className="print:hidden">
      <CardContent>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div
            className="flex flex-wrap gap-1"
            role="tablist"
            aria-label={t('shop.orders.byStatus')}
          >
            {BOARD_STATUSES.map((s) => (
              <Button
                key={s}
                role="tab"
                aria-selected={s === status}
                variant={s === status ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => {
                  update({ status: s });
                }}
              >
                {t(`shop.status.${s}`)}
              </Button>
            ))}
          </div>
          <div className="relative ml-auto w-full max-w-xs">
            <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (params.get('page')) update({});
              }}
              placeholder={t('shop.orders.searchPlaceholder')}
              aria-label={t('shop.orders.searchPlaceholder')}
              className="pl-8"
              maxLength={100}
            />
          </div>
        </div>

        {orders.isPending ? (
          <LoadingBlock rows={6} />
        ) : orders.isError ? (
          <ErrorState error={orders.error} onRetry={() => void orders.refetch()} />
        ) : orders.data.items.length === 0 ? (
          <EmptyState>{t('shop.orders.empty')}</EmptyState>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('shop.orders.number')}</TableHead>
                  <TableHead>{t('shop.orders.buyer')}</TableHead>
                  <TableHead className="hidden md:table-cell">{t('shop.orders.items')}</TableHead>
                  <TableHead className="text-right">{t('shop.orders.total')}</TableHead>
                  <TableHead>{t('shop.orders.status')}</TableHead>
                  <TableHead className="hidden lg:table-cell">{t('shop.orders.paidAt')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.data.items.map((o) => (
                  <TableRow
                    key={o.id}
                    className="cursor-pointer"
                    tabIndex={0}
                    onClick={() => {
                      update({ order: o.id }, false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') update({ order: o.id }, false);
                    }}
                  >
                    <TableCell className="font-mono text-xs">{o.orderNumber}</TableCell>
                    <TableCell>
                      <div className="font-medium">{o.userName ?? t('users.noName')}</div>
                      <div className="text-xs text-muted-foreground">{o.city ?? '—'}</div>
                    </TableCell>
                    <TableCell className="hidden tabular-nums md:table-cell">
                      {o.itemCount}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatRupees(o.totalPaise, locale)}
                    </TableCell>
                    <TableCell>
                      <OrderStatusBadge status={o.status} />
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap tabular-nums lg:table-cell">
                      {formatDateTime(o.paidAt ?? o.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination
              page={page}
              pageSize={SHOP_PAGE_SIZE}
              totalCount={orders.data.totalCount}
              onPageChange={(next) => {
                update({ page: String(next) }, false);
              }}
            />
          </>
        )}
      </CardContent>
      <OrderDrawer
        id={selected}
        onClose={() => {
          update({ order: null }, false);
        }}
      />
    </Card>
  );
}
