import { ChevronLeft, ChevronRight, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/common/PageHeader';
import { ErrorState, LoadingBlock } from '@/components/common/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  HOROSCOPE_PERIODS,
  dayStatus,
  formatPeriod,
  horoscopeEditorPath,
  isHoroscopePeriod,
  periodStart,
  reviewDates,
  useHoroscopeRange,
  useHoroscopeReview,
  type AdminHoroscopeDaySummary,
  type DayStatus,
  type HoroscopePeriod,
} from '@/features/horoscopes/api';
import { currentLocale } from '@/i18n';
import { todayIst } from '@/lib/format';
import { cn } from '@/lib/utils';

const STATUS_STYLE: Record<DayStatus, string> = {
  live: 'border-emerald-500/40 bg-emerald-500/10',
  scheduled: 'border-sky-500/40 bg-sky-500/10',
  review: 'border-orange-500/50 bg-orange-500/10',
  draft: 'border-amber-500/40 bg-amber-500/10',
  empty: '',
};

const STATUS_LABEL = {
  live: 'horoscopes.statusLive',
  scheduled: 'horoscopes.statusScheduled',
  review: 'horoscopes.statusReview',
  draft: 'horoscopes.statusDraft',
  empty: 'horoscopes.statusEmpty',
} as const;

const PERIOD_LABEL = {
  daily: 'horoscopes.periodDaily',
  monthly: 'horoscopes.periodMonthly',
  yearly: 'horoscopes.periodYearly',
} as const;

const PERIOD_DESCRIPTION = {
  daily: 'horoscopes.description',
  monthly: 'horoscopes.descriptionMonthly',
  yearly: 'horoscopes.descriptionYearly',
} as const;

const CURRENT_LABEL = {
  daily: 'horoscopes.today',
  monthly: 'horoscopes.thisMonth',
  yearly: 'horoscopes.thisYear',
} as const;

/** Years shown at once on the yearly calendar. */
const YEARS_PER_PAGE = 6;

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
  const periodParam = params.get('period');
  const period: HoroscopePeriod = isHoroscopePeriod(periodParam) ? periodParam : 'daily';

  return (
    <>
      <PageHeader
        title={t('horoscopes.title')}
        description={t(PERIOD_DESCRIPTION[period])}
        actions={
          <Button asChild>
            <Link to={horoscopeEditorPath(period, today)}>{t(CURRENT_LABEL[period])}</Link>
          </Button>
        }
      />
      <ReviewBanner key={period} period={period} />
      <div
        role="tablist"
        aria-label={t('horoscopes.period')}
        className="mb-4 inline-flex gap-1 rounded-lg border p-1"
      >
        {HOROSCOPE_PERIODS.map((p) => (
          <Button
            key={p}
            role="tab"
            aria-selected={p === period}
            size="sm"
            variant={p === period ? 'default' : 'ghost'}
            onClick={() => {
              setParams(p === 'daily' ? {} : { period: p });
            }}
          >
            {t(PERIOD_LABEL[p])}
          </Button>
        ))}
      </div>
      {period === 'daily' ? (
        <DayCalendar today={today} />
      ) : period === 'monthly' ? (
        <MonthCalendar today={today} />
      ) : (
        <YearCalendar today={today} />
      )}
    </>
  );
}

/** Days (months, years) with generated horoscopes waiting for the astrologer, with links to each. */
function ReviewBanner({ period }: { period: HoroscopePeriod }) {
  const { t } = useTranslation();
  const review = useHoroscopeReview(period);
  const dates = reviewDates(review.data?.items ?? []);
  if (dates.length === 0) return null;
  const locale = currentLocale();
  return (
    <div
      role="status"
      className="mb-4 flex flex-col gap-2 rounded-lg border border-orange-500/40 bg-orange-500/10 p-3 text-sm"
    >
      <p className="flex items-center gap-1.5 font-medium">
        <TriangleAlert className="size-4" />
        {t('horoscopes.reviewBanner', { count: review.data?.totalCount ?? 0 })}
      </p>
      <div className="flex flex-wrap gap-2">
        {dates.map(({ date, count }) => (
          <Button key={date} asChild size="sm" variant="outline">
            <Link to={horoscopeEditorPath(period, date)}>
              {formatPeriod(period, date, locale)}
              <Badge variant="secondary">{count}</Badge>
            </Link>
          </Button>
        ))}
      </div>
    </div>
  );
}

function Pager({
  label,
  previousLabel,
  nextLabel,
  onShift,
}: {
  label: string;
  previousLabel: string;
  nextLabel: string;
  onShift: (delta: number) => void;
}) {
  return (
    <div className="mb-4 flex items-center gap-2">
      <Button
        variant="outline"
        size="icon"
        aria-label={previousLabel}
        onClick={() => {
          onShift(-1);
        }}
      >
        <ChevronLeft />
      </Button>
      <h2 className="min-w-40 text-center font-medium capitalize">{label}</h2>
      <Button
        variant="outline"
        size="icon"
        aria-label={nextLabel}
        onClick={() => {
          onShift(1);
        }}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}

/** One calendar cell: a day, month or year with its publishing state. */
function PeriodCell({
  period,
  summary,
  title,
  current,
  now,
}: {
  period: HoroscopePeriod;
  summary: AdminHoroscopeDaySummary;
  title: string;
  current: boolean;
  now: number;
}) {
  const { t } = useTranslation();
  const status = dayStatus(summary, now);
  return (
    <Link
      to={horoscopeEditorPath(period, summary.date)}
      className={cn(
        'flex min-h-24 flex-col gap-1 rounded-lg border p-2 text-sm transition-colors hover:bg-muted',
        STATUS_STYLE[status],
        current && 'ring-2 ring-primary',
      )}
    >
      <span className="font-medium capitalize tabular-nums">{title}</span>
      <Badge variant={status === 'empty' ? 'outline' : 'secondary'} className="w-fit">
        {t(STATUS_LABEL[status])}
      </Badge>
      {status === 'review' ? (
        <span className="text-xs text-muted-foreground tabular-nums">
          {t('horoscopes.toReview', { count: summary.needsReview ?? 0 })}
        </span>
      ) : (
        status !== 'empty' && (
          <span className="text-xs text-muted-foreground tabular-nums">
            {t('horoscopes.written', { count: summary.complete })}
          </span>
        )
      )}
    </Link>
  );
}

function RangeView({
  range,
  children,
}: {
  range: ReturnType<typeof useHoroscopeRange>;
  children: (data: AdminHoroscopeDaySummary[]) => ReactNode;
}) {
  if (range.isPending) return <LoadingBlock rows={6} />;
  if (range.isError) return <ErrorState error={range.error} onRetry={() => void range.refetch()} />;
  return <>{children(range.data)}</>;
}

function DayCalendar({ today }: { today: string }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const monthParam = params.get('month');
  const month = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : today.slice(0, 7);
  const { from, to, year, monthIndex } = monthBounds(month);
  const range = useHoroscopeRange('daily', from, to);
  const [now] = useState(() => Date.now());

  const locale = currentLocale();
  // Monday-first weekday names (2024-01-01 was a Monday).
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(
      new Date(Date.UTC(2024, 0, 1 + i)),
    ),
  );
  const leadingBlanks = (new Date(Date.UTC(year, monthIndex, 1)).getUTCDay() + 6) % 7;

  return (
    <>
      <Pager
        label={formatPeriod('monthly', from, locale)}
        previousLabel={t('horoscopes.previousMonth')}
        nextLabel={t('horoscopes.nextMonth')}
        onShift={(delta) => {
          setParams({ month: shiftMonth(month, delta) });
        }}
      />
      <RangeView range={range}>
        {(days) => (
          <div className="grid grid-cols-7 gap-2">
            {weekdays.map((w) => (
              <div key={w} className="px-1 text-xs font-medium text-muted-foreground">
                {w}
              </div>
            ))}
            {Array.from({ length: leadingBlanks }, (_, i) => (
              <div key={`blank-${String(i)}`} />
            ))}
            {days.map((day) => (
              <PeriodCell
                key={day.date}
                period="daily"
                summary={day}
                title={String(Number(day.date.slice(8)))}
                current={day.date === today}
                now={now}
              />
            ))}
          </div>
        )}
      </RangeView>
    </>
  );
}

function MonthCalendar({ today }: { today: string }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const yearParam = params.get('year');
  const year =
    yearParam && /^\d{4}$/.test(yearParam) ? Number(yearParam) : Number(today.slice(0, 4));
  const range = useHoroscopeRange('monthly', `${String(year)}-01-01`, `${String(year)}-12-31`);
  const [now] = useState(() => Date.now());
  const locale = currentLocale();
  const thisMonth = periodStart('monthly', today);

  return (
    <>
      <Pager
        label={String(year)}
        previousLabel={t('horoscopes.previousYear')}
        nextLabel={t('horoscopes.nextYear')}
        onShift={(delta) => {
          setParams({ period: 'monthly', year: String(year + delta) });
        }}
      />
      <RangeView range={range}>
        {(months) => (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {months.map((month) => (
              <PeriodCell
                key={month.date}
                period="monthly"
                summary={month}
                title={new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
                  new Date(`${month.date}T00:00:00Z`),
                )}
                current={month.date === thisMonth}
                now={now}
              />
            ))}
          </div>
        )}
      </RangeView>
    </>
  );
}

function YearCalendar({ today }: { today: string }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const thisYear = Number(today.slice(0, 4));
  const startParam = params.get('from');
  const start = startParam && /^\d{4}$/.test(startParam) ? Number(startParam) : thisYear - 1;
  const end = start + YEARS_PER_PAGE - 1;
  const range = useHoroscopeRange('yearly', `${String(start)}-01-01`, `${String(end)}-12-31`);
  const [now] = useState(() => Date.now());

  return (
    <>
      <Pager
        label={`${String(start)} – ${String(end)}`}
        previousLabel={t('horoscopes.previousYears')}
        nextLabel={t('horoscopes.nextYears')}
        onShift={(delta) => {
          setParams({ period: 'yearly', from: String(start + delta * YEARS_PER_PAGE) });
        }}
      />
      <RangeView range={range}>
        {(years) => (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {years.map((year) => (
              <PeriodCell
                key={year.date}
                period="yearly"
                summary={year}
                title={year.date.slice(0, 4)}
                current={Number(year.date.slice(0, 4)) === thisYear}
                now={now}
              />
            ))}
          </div>
        )}
      </RangeView>
    </>
  );
}
