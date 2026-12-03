import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/common/PageHeader';
import { ErrorState, LoadingBlock } from '@/components/common/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { dayStatus, useHoroscopeRange, type DayStatus } from '@/features/horoscopes/api';
import { useState } from 'react';
import { currentLocale } from '@/i18n';
import { todayIst } from '@/lib/format';
import { cn } from '@/lib/utils';

const STATUS_STYLE: Record<DayStatus, string> = {
  live: 'border-emerald-500/40 bg-emerald-500/10',
  scheduled: 'border-sky-500/40 bg-sky-500/10',
  draft: 'border-amber-500/40 bg-amber-500/10',
  empty: '',
};

const STATUS_LABEL = {
  live: 'horoscopes.statusLive',
  scheduled: 'horoscopes.statusScheduled',
  draft: 'horoscopes.statusDraft',
  empty: 'horoscopes.statusEmpty',
} as const;

function monthBounds(month: string) {
  const [y = 1970, m = 1] = month.split('-').map(Number);
  const from = `${month}-01`;
  const to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return { from, to, year: y, monthIndex: m - 1 };
}

function shiftMonth(month: string, delta: number) {
  const [y = 1970, m = 1] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}

export function HoroscopesPage() {
  const { t } = useTranslation();
  const today = todayIst();
  const [params, setParams] = useSearchParams();
  const monthParam = params.get('month');
  const month = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : today.slice(0, 7);
  const { from, to, year, monthIndex } = monthBounds(month);
  const range = useHoroscopeRange(from, to);
  const [now] = useState(() => Date.now());

  const locale = currentLocale();
  const monthLabel = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, monthIndex, 1)));
  // Monday-first weekday names (2024-01-01 was a Monday).
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(
      new Date(Date.UTC(2024, 0, 1 + i)),
    ),
  );
  const leadingBlanks = (new Date(Date.UTC(year, monthIndex, 1)).getUTCDay() + 6) % 7;
  const setMonth = (value: string) => {
    setParams({ month: value });
  };

  return (
    <>
      <PageHeader
        title={t('horoscopes.title')}
        description={t('horoscopes.description')}
        actions={
          <Button asChild>
            <Link to={`/horoscopes/${today}`}>{t('horoscopes.today')}</Link>
          </Button>
        }
      />
      <div className="mb-4 flex items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label={t('horoscopes.previousMonth')}
          onClick={() => {
            setMonth(shiftMonth(month, -1));
          }}
        >
          <ChevronLeft />
        </Button>
        <h2 className="min-w-40 text-center font-medium capitalize">{monthLabel}</h2>
        <Button
          variant="outline"
          size="icon"
          aria-label={t('horoscopes.nextMonth')}
          onClick={() => {
            setMonth(shiftMonth(month, 1));
          }}
        >
          <ChevronRight />
        </Button>
      </div>

      {range.isPending ? (
        <LoadingBlock rows={6} />
      ) : range.isError ? (
        <ErrorState error={range.error} onRetry={() => void range.refetch()} />
      ) : (
        <div className="grid grid-cols-7 gap-2">
          {weekdays.map((w) => (
            <div key={w} className="px-1 text-xs font-medium text-muted-foreground">
              {w}
            </div>
          ))}
          {Array.from({ length: leadingBlanks }, (_, i) => (
            <div key={`blank-${String(i)}`} />
          ))}
          {range.data.map((day) => {
            const status = dayStatus(day, now);
            const dayNumber = Number(day.date.slice(8));
            return (
              <Link
                key={day.date}
                to={`/horoscopes/${day.date}`}
                className={cn(
                  'flex min-h-24 flex-col gap-1 rounded-lg border p-2 text-sm transition-colors hover:bg-muted',
                  STATUS_STYLE[status],
                  day.date === today && 'ring-2 ring-primary',
                )}
              >
                <span className="font-medium tabular-nums">{dayNumber}</span>
                <Badge variant={status === 'empty' ? 'outline' : 'secondary'} className="w-fit">
                  {t(STATUS_LABEL[status])}
                </Badge>
                {status !== 'empty' && (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {t('horoscopes.written', { count: day.complete })}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
