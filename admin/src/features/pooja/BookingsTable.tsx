import { Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Field } from '@/components/common/Field';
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
import { BookingDrawer } from '@/features/pooja/BookingDrawer';
import { PoojaStatusBadge } from '@/features/pooja/PoojaStatusBadge';
import {
  FILTER_STATUSES,
  POOJA_PAGE_SIZE,
  useBookings,
  type BookingView,
  type PoojaBookingStatus,
} from '@/features/pooja/api';
import { currentLocale } from '@/i18n';
import { addDays, formatDateTime, formatLocalDateLong, todayIst } from '@/lib/format';
import { useDebouncedValue } from '@/lib/useDebouncedValue';

function isStatus(value: string | null): value is PoojaBookingStatus {
  return (FILTER_STATUSES as readonly (string | null)[]).includes(value);
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Pooja bookings. <c>awaitingDate</c>: paid bookings the astrologer still has to give a muhurat date, oldest first.
 * <c>schedule</c>: dated bookings in a date range (default: today and the next 30 days). Empty: all paid bookings, with a
 * status filter.
 */
export function BookingsTable({ view }: { view: BookingView }) {
  const { t } = useTranslation();
  const locale = currentLocale();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');
  const debounced = useDebouncedValue(search.trim());
  const fromParam = params.get('from');
  const toParam = params.get('to');
  const from = fromParam && DATE.test(fromParam) ? fromParam : todayIst();
  const to = toParam && DATE.test(toParam) ? toParam : addDays(from, 30);
  const statusParam = params.get('status');
  const status: PoojaBookingStatus | '' = view === '' && isStatus(statusParam) ? statusParam : '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const selected = params.get('booking');
  const bookings = useBookings({ view, from, to, status, search: debounced, page });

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
    <Card>
      <CardContent>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          {view === 'schedule' && (
            <>
              <Field id="pooja-from" label={t('pooja.bookings.from')}>
                <Input
                  id="pooja-from"
                  type="date"
                  value={from}
                  onChange={(e) => {
                    update({ from: e.target.value });
                  }}
                />
              </Field>
              <Field id="pooja-to" label={t('pooja.bookings.to')}>
                <Input
                  id="pooja-to"
                  type="date"
                  value={to}
                  min={from}
                  onChange={(e) => {
                    update({ to: e.target.value });
                  }}
                />
              </Field>
            </>
          )}
          {view === '' && (
            <div
              className="flex flex-wrap gap-1"
              role="tablist"
              aria-label={t('pooja.bookings.byStatus')}
            >
              <Button
                role="tab"
                aria-selected={status === ''}
                variant={status === '' ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => {
                  update({ status: null });
                }}
              >
                {t('pooja.bookings.allPaid')}
              </Button>
              {FILTER_STATUSES.map((s) => (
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
                  {t(`pooja.status.${s}`)}
                </Button>
              ))}
            </div>
          )}
          <div className="relative ml-auto w-full max-w-xs">
            <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (params.get('page')) update({});
              }}
              placeholder={t('pooja.bookings.searchPlaceholder')}
              aria-label={t('pooja.bookings.searchPlaceholder')}
              className="pl-8"
              maxLength={100}
            />
          </div>
        </div>

        {view === 'awaitingDate' && (
          <p className="mb-3 text-sm text-muted-foreground">{t('pooja.bookings.awaitingHint')}</p>
        )}

        {bookings.isPending ? (
          <LoadingBlock rows={6} />
        ) : bookings.isError ? (
          <ErrorState error={bookings.error} onRetry={() => void bookings.refetch()} />
        ) : bookings.data.items.length === 0 ? (
          <EmptyState>
            {view === 'awaitingDate'
              ? t('pooja.bookings.emptyAwaiting')
              : t('pooja.bookings.empty')}
          </EmptyState>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>
                    {view === 'schedule' ? t('pooja.bookings.date') : t('pooja.bookings.number')}
                  </TableHead>
                  <TableHead>{t('pooja.bookings.pooja')}</TableHead>
                  <TableHead>{t('pooja.bookings.user')}</TableHead>
                  <TableHead className="hidden md:table-cell">
                    {view === 'awaitingDate'
                      ? t('pooja.bookings.preferred')
                      : t('pooja.bookings.participants')}
                  </TableHead>
                  <TableHead className="text-right">{t('pooja.bookings.paid')}</TableHead>
                  <TableHead>{t('pooja.bookings.status')}</TableHead>
                  <TableHead className="hidden lg:table-cell">
                    {t('pooja.bookings.bookedAt')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bookings.data.items.map((b) => (
                  <TableRow
                    key={b.id}
                    className="cursor-pointer"
                    tabIndex={0}
                    onClick={() => {
                      update({ booking: b.id }, false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') update({ booking: b.id }, false);
                    }}
                  >
                    <TableCell className="whitespace-nowrap">
                      {view === 'schedule' && b.poojaDate ? (
                        <>
                          <div className="font-medium">{formatLocalDateLong(b.poojaDate)}</div>
                          <div className="text-xs text-muted-foreground">
                            {b.muhuratText ?? '—'}
                          </div>
                        </>
                      ) : (
                        <span className="font-mono text-xs">{b.bookingNumber}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{b.poojaNameEn}</div>
                      <div className="text-xs text-muted-foreground">{b.placeNameEn}</div>
                    </TableCell>
                    <TableCell>{b.userName ?? t('users.noName')}</TableCell>
                    <TableCell className="hidden tabular-nums md:table-cell">
                      {view === 'awaitingDate'
                        ? b.preferredDate
                          ? formatLocalDateLong(b.preferredDate)
                          : t('pooja.bookings.noPreference')
                        : b.participantCount}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatRupees(b.paidPaise, locale)}
                      {b.paidPaise < b.pricePaise && (
                        <div className="text-xs text-amber-700 dark:text-amber-300">
                          {t('pooja.bookings.due', {
                            amount: formatRupees(b.pricePaise - b.paidPaise, locale),
                          })}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <PoojaStatusBadge status={b.status} />
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap tabular-nums lg:table-cell">
                      {formatDateTime(b.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination
              page={page}
              pageSize={POOJA_PAGE_SIZE}
              totalCount={bookings.data.totalCount}
              onPageChange={(next) => {
                update({ page: String(next) }, false);
              }}
            />
          </>
        )}
      </CardContent>
      <BookingDrawer
        id={selected}
        onClose={() => {
          update({ booking: null }, false);
        }}
      />
    </Card>
  );
}
