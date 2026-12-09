import { IndianRupee, Search, Undo2, Wallet } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/common/PageHeader';
import { Pagination } from '@/components/common/Pagination';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatRupees } from '@/features/consultations/api';
import {
  PAYMENT_STATUSES,
  PAYMENTS_PAGE_SIZE,
  usePaymentSummary,
  usePayments,
  type PaymentPurposeType,
  type PaymentStatus,
} from '@/features/payments/api';
import { PaymentDrawer } from '@/features/payments/PaymentDrawer';
import { PaymentStatusBadge } from '@/features/payments/PaymentStatusBadge';
import { currentLocale } from '@/i18n';
import { formatDateTime, formatPhone } from '@/lib/format';
import { useDebouncedValue } from '@/lib/useDebouncedValue';

const ALL = 'all';
const PURPOSES: readonly PaymentPurposeType[] = ['consultation', 'shopOrder', 'pooja'];

function isStatus(value: string | null): value is PaymentStatus {
  return (PAYMENT_STATUSES as readonly (string | null)[]).includes(value);
}

function isPurpose(value: string | null): value is PaymentPurposeType {
  return (PURPOSES as readonly (string | null)[]).includes(value);
}

/** Payments with filters, this month's totals, and a drawer with refunds. */
export function PaymentsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');
  const debounced = useDebouncedValue(search.trim());
  const statusParam = params.get('status');
  const purposeParam = params.get('purpose');
  const status = isStatus(statusParam) ? statusParam : '';
  const purposeType = isPurpose(purposeParam) ? purposeParam : '';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const selected = params.get('payment');
  const locale = currentLocale();

  const payments = usePayments({ from, to, status, purposeType, search: debounced, page });
  const summary = usePaymentSummary();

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

  const cards = summary.data
    ? [
        {
          label: t('payments.summary.receivedMonth'),
          value: summary.data.thisMonth.capturedPaise,
          hint: t('payments.summary.count', { count: summary.data.thisMonth.paymentCount }),
          icon: IndianRupee,
        },
        {
          label: t('payments.summary.refundedMonth'),
          value: summary.data.thisMonth.refundedPaise,
          hint: t('payments.summary.refundedHint'),
          icon: Undo2,
        },
        {
          label: t('payments.summary.netMonth'),
          value: summary.data.thisMonth.netPaise,
          hint: t('payments.summary.netHint'),
          icon: Wallet,
        },
      ]
    : [];

  return (
    <>
      <PageHeader title={t('payments.title')} description={t('payments.description')} />
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        {cards.map(({ label, value, hint, icon: Icon }) => (
          <Card key={label}>
            <CardHeader>
              <CardDescription className="flex items-center gap-2">
                <Icon className="size-4" />
                {label}
              </CardDescription>
              <CardTitle className="text-2xl tabular-nums">{formatRupees(value, locale)}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">{hint}</CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardContent>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <div className="relative w-full max-w-xs">
              <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  if (params.get('page')) update({});
                }}
                placeholder={t('payments.searchPlaceholder')}
                aria-label={t('payments.searchPlaceholder')}
                className="pl-8"
                maxLength={100}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="payments-status" className="text-xs">
                {t('payments.columns.status')}
              </Label>
              <Select
                value={status || ALL}
                onValueChange={(value) => {
                  update({ status: value === ALL ? null : value });
                }}
              >
                <SelectTrigger id="payments-status" className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{t('payments.allStatuses')}</SelectItem>
                  {PAYMENT_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {t(`payments.status.${s}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="payments-purpose" className="text-xs">
                {t('payments.columns.for')}
              </Label>
              <Select
                value={purposeType || ALL}
                onValueChange={(value) => {
                  update({ purpose: value === ALL ? null : value });
                }}
              >
                <SelectTrigger id="payments-purpose" className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{t('payments.allPurposes')}</SelectItem>
                  {PURPOSES.map((p) => (
                    <SelectItem key={p} value={p}>
                      {t(`payments.purpose.${p}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="payments-from" className="text-xs">
                {t('payments.from')}
              </Label>
              <Input
                id="payments-from"
                type="date"
                value={from}
                max={to || undefined}
                className="w-40"
                onChange={(e) => {
                  update({ from: e.target.value });
                }}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="payments-to" className="text-xs">
                {t('payments.to')}
              </Label>
              <Input
                id="payments-to"
                type="date"
                value={to}
                min={from || undefined}
                className="w-40"
                onChange={(e) => {
                  update({ to: e.target.value });
                }}
              />
            </div>
          </div>

          {payments.isPending ? (
            <LoadingBlock rows={6} />
          ) : payments.isError ? (
            <ErrorState error={payments.error} onRetry={() => void payments.refetch()} />
          ) : payments.data.items.length === 0 ? (
            <EmptyState>{t('payments.empty')}</EmptyState>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('payments.columns.date')}</TableHead>
                    <TableHead>{t('payments.columns.user')}</TableHead>
                    <TableHead className="hidden md:table-cell">
                      {t('payments.columns.for')}
                    </TableHead>
                    <TableHead className="text-right">{t('payments.columns.amount')}</TableHead>
                    <TableHead>{t('payments.columns.status')}</TableHead>
                    <TableHead className="hidden lg:table-cell">
                      {t('payments.columns.receipt')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.data.items.map((p) => (
                    <TableRow
                      key={p.id}
                      className="cursor-pointer"
                      tabIndex={0}
                      onClick={() => {
                        update({ payment: p.id }, false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') update({ payment: p.id }, false);
                      }}
                    >
                      <TableCell className="whitespace-nowrap tabular-nums">
                        {formatDateTime(p.capturedAt ?? p.createdAt)}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{p.userName ?? t('users.noName')}</div>
                        <div className="text-muted-foreground tabular-nums">
                          {formatPhone(p.userPhone)}
                        </div>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <div>{t(`payments.purpose.${p.purposeType}`)}</div>
                        <div className="font-mono text-xs text-muted-foreground">
                          {p.purposeReference ?? '—'}
                        </div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        <div className="font-medium">{formatRupees(p.amountPaise, locale)}</div>
                        {p.refundedPaise > 0 && (
                          <div className="text-xs text-muted-foreground">
                            −{formatRupees(p.refundedPaise, locale)}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <PaymentStatusBadge status={p.status} />
                      </TableCell>
                      <TableCell className="hidden font-mono text-xs lg:table-cell">
                        {p.invoiceNumber ?? '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pagination
                page={page}
                pageSize={PAYMENTS_PAGE_SIZE}
                totalCount={payments.data.totalCount}
                onPageChange={(next) => {
                  update({ page: String(next) }, false);
                }}
              />
            </>
          )}
        </CardContent>
      </Card>
      <PaymentDrawer
        id={selected}
        onClose={() => {
          update({ payment: null }, false);
        }}
      />
    </>
  );
}
