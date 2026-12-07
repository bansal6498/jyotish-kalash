import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { ErrorState, LoadingBlock } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { BookingDrawer } from '@/features/consultations/BookingDrawer';
import { useBookingCalendar, type BookingListItem } from '@/features/consultations/api';
import { BookingStatusBadge } from '@/features/consultations/StatusBadge';
import { formatTimeIst, istDate } from '@/features/consultations/time';
import { addDays, formatLocalDateLong, todayIst } from '@/lib/format';
import { cn } from '@/lib/utils';

type View = 'day' | 'week';

/** Monday of the week containing a YYYY-MM-DD date. */
function mondayOf(date: string): string {
  const [y = 1970, m = 1, d = 1] = date.split('-').map(Number);
  const weekday = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  return addDays(date, -weekday);
}

/** Day or week view of bookings that hold time (confirmed, unpaid holds, completed, no-show). */
export function BookingsCalendar() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const today = todayIst();
  const view: View = params.get('view') === 'day' ? 'day' : 'week';
  const dateParam = params.get('date');
  const date = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : today;
  const from = view === 'week' ? mondayOf(date) : date;
  const to = view === 'week' ? addDays(from, 6) : date;
  const days = Array.from({ length: view === 'week' ? 7 : 1 }, (_, i) => addDays(from, i));
  const calendar = useBookingCalendar(from, to);
  const selected = params.get('booking');

  const update = (changes: Record<string, string | null>) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );
  };
  const step = view === 'week' ? 7 : 1;

  const byDay = new Map<string, BookingListItem[]>();
  for (const b of calendar.data ?? []) {
    const key = istDate(b.startAt);
    byDay.set(key, [...(byDay.get(key) ?? []), b]);
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label={t('consultations.calendar.previous')}
          onClick={() => {
            update({ date: addDays(date, -step) });
          }}
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            update({ date: today });
          }}
        >
          {t('consultations.calendar.today')}
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label={t('consultations.calendar.next')}
          onClick={() => {
            update({ date: addDays(date, step) });
          }}
        >
          <ChevronRight />
        </Button>
        <h2 className="mx-2 font-medium">
          {view === 'week'
            ? `${formatLocalDateLong(from)} – ${formatLocalDateLong(to)}`
            : formatLocalDateLong(date)}
        </h2>
        <div className="ml-auto flex gap-1">
          {(['day', 'week'] as const).map((v) => (
            <Button
              key={v}
              size="sm"
              variant={v === view ? 'secondary' : 'ghost'}
              aria-pressed={v === view}
              onClick={() => {
                update({ view: v });
              }}
            >
              {t(`consultations.calendar.${v}`)}
            </Button>
          ))}
        </div>
      </div>

      {calendar.isPending ? (
        <LoadingBlock rows={6} />
      ) : calendar.isError ? (
        <ErrorState error={calendar.error} onRetry={() => void calendar.refetch()} />
      ) : (
        <div className={cn('grid gap-2', view === 'week' ? 'md:grid-cols-7' : 'grid-cols-1')}>
          {days.map((day) => {
            const items = byDay.get(day) ?? [];
            return (
              <section
                key={day}
                aria-label={formatLocalDateLong(day)}
                className={cn(
                  'flex min-h-32 flex-col gap-2 rounded-lg border p-2',
                  day === today && 'ring-2 ring-primary',
                )}
              >
                <button
                  type="button"
                  className="text-left text-xs font-medium text-muted-foreground hover:underline"
                  onClick={() => {
                    update({ view: 'day', date: day });
                  }}
                >
                  {formatLocalDateLong(day)}
                </button>
                {items.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {t('consultations.calendar.free')}
                  </p>
                ) : (
                  items.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      className="flex flex-col gap-1 rounded-md border bg-card p-2 text-left text-xs transition-colors hover:bg-muted"
                      onClick={() => {
                        update({ booking: b.id });
                      }}
                    >
                      <span className="font-medium tabular-nums">
                        {formatTimeIst(b.startAt)} – {formatTimeIst(b.endAt)}
                      </span>
                      <span className="truncate">
                        {b.userName ?? t('users.noName')} · {t(`consultations.mode.${b.mode}`)}
                      </span>
                      <span className="flex flex-wrap items-center gap-1">
                        <BookingStatusBadge status={b.status} />
                        {b.status === 'confirmed' && !b.hasMeetLink && (
                          <span className="text-amber-700 dark:text-amber-300">
                            {t('consultations.calendar.noMeet')}
                          </span>
                        )}
                      </span>
                    </button>
                  ))
                )}
              </section>
            );
          })}
        </div>
      )}
      <BookingDrawer
        id={selected}
        onClose={() => {
          update({ booking: null });
        }}
      />
    </>
  );
}
