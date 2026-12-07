import { Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Pagination } from '@/components/common/Pagination';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states';
import { Card, CardContent } from '@/components/ui/card';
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
import { BookingDrawer } from '@/features/consultations/BookingDrawer';
import {
  BOOKING_STATUSES,
  BOOKINGS_PAGE_SIZE,
  formatRupees,
  useBookings,
  type BookingStatus,
} from '@/features/consultations/api';
import { BookingStatusBadge } from '@/features/consultations/StatusBadge';
import { formatTimeIst } from '@/features/consultations/time';
import { currentLocale } from '@/i18n';
import { formatDate, formatPhone } from '@/lib/format';
import { useDebouncedValue } from '@/lib/useDebouncedValue';

const ALL = 'all';

function isStatus(value: string | null): value is BookingStatus {
  return (BOOKING_STATUSES as readonly (string | null)[]).includes(value);
}

/** Bookings table with date, status and text filters; a row opens the detail drawer. */
export function BookingsTable() {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');
  const debounced = useDebouncedValue(search.trim());
  const statusParam = params.get('status');
  const status = isStatus(statusParam) ? statusParam : '';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const selected = params.get('booking');

  const bookings = useBookings({ from, to, status, search: debounced, page });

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
          <div className="relative w-full max-w-xs">
            <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (params.get('page')) update({});
              }}
              placeholder={t('consultations.searchPlaceholder')}
              aria-label={t('consultations.searchPlaceholder')}
              className="pl-8"
              maxLength={100}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="bookings-status" className="text-xs">
              {t('consultations.columns.status')}
            </Label>
            <Select
              value={status || ALL}
              onValueChange={(value) => {
                update({ status: value === ALL ? null : value });
              }}
            >
              <SelectTrigger id="bookings-status" className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t('consultations.allStatuses')}</SelectItem>
                {BOOKING_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {t(`consultations.status.${s}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="bookings-from" className="text-xs">
              {t('consultations.from')}
            </Label>
            <Input
              id="bookings-from"
              type="date"
              value={from}
              className="w-40"
              onChange={(e) => {
                update({ from: e.target.value });
              }}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="bookings-to" className="text-xs">
              {t('consultations.to')}
            </Label>
            <Input
              id="bookings-to"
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

        {bookings.isPending ? (
          <LoadingBlock rows={6} />
        ) : bookings.isError ? (
          <ErrorState error={bookings.error} onRetry={() => void bookings.refetch()} />
        ) : bookings.data.items.length === 0 ? (
          <EmptyState>{t('consultations.noBookings')}</EmptyState>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('consultations.columns.when')}</TableHead>
                  <TableHead>{t('consultations.columns.user')}</TableHead>
                  <TableHead className="hidden md:table-cell">
                    {t('consultations.columns.type')}
                  </TableHead>
                  <TableHead className="hidden lg:table-cell">
                    {t('consultations.columns.number')}
                  </TableHead>
                  <TableHead>{t('consultations.columns.status')}</TableHead>
                  <TableHead className="hidden md:table-cell">
                    {t('consultations.columns.meet')}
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
                    <TableCell className="tabular-nums">
                      <div className="font-medium">{formatDate(b.startAt)}</div>
                      <div className="text-muted-foreground">
                        {formatTimeIst(b.startAt)} – {formatTimeIst(b.endAt)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{b.userName ?? t('users.noName')}</div>
                      <div className="text-muted-foreground tabular-nums">
                        {formatPhone(b.userPhone)}
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <div>{i18n.language === 'hi' ? b.typeNameHi : b.typeNameEn}</div>
                      <div className="text-muted-foreground">
                        {t(`consultations.mode.${b.mode}`)} ·{' '}
                        {formatRupees(b.pricePaise, currentLocale())}
                      </div>
                    </TableCell>
                    <TableCell className="hidden font-mono text-xs lg:table-cell">
                      {b.bookingNumber}
                    </TableCell>
                    <TableCell>
                      <BookingStatusBadge status={b.status} />
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {b.hasMeetLink ? t('consultations.meetSet') : '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination
              page={page}
              pageSize={BOOKINGS_PAGE_SIZE}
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
