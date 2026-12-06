import { Loader2, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Field } from '@/components/common/Field';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  WEEK_DAYS,
  useAvailability,
  useBlockedPeriods,
  useCreateBlockedPeriod,
  useDeleteBlockedPeriod,
  useSaveAvailability,
  type AvailabilityWindow,
  type DayOfWeek,
} from '@/features/consultations/api';
import { fromTimeInput, toTimeInput } from '@/features/consultations/time';
import { errorMessage } from '@/lib/errors';
import { addDays, formatDateTime, istLocalToIso, todayIst } from '@/lib/format';

export function ScheduleEditor() {
  return (
    <div className="flex flex-col gap-4">
      <WeeklyHours />
      <BlockedTime />
    </div>
  );
}

// ---------- Weekly hours ----------

function WeeklyHours() {
  const { t } = useTranslation();
  const availability = useAvailability();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('consultations.schedule.weeklyTitle')}</CardTitle>
        <CardDescription>{t('consultations.schedule.weeklyDescription')}</CardDescription>
      </CardHeader>
      <CardContent>
        {availability.isPending ? (
          <LoadingBlock rows={7} />
        ) : availability.isError ? (
          <ErrorState error={availability.error} onRetry={() => void availability.refetch()} />
        ) : (
          <WeeklyHoursForm key={JSON.stringify(availability.data)} initial={availability.data} />
        )}
      </CardContent>
    </Card>
  );
}

interface Draft {
  key: number;
  day: DayOfWeek;
  start: string;
  end: string;
  active: boolean;
}

let nextKey = 0;

function toDrafts(windows: AvailabilityWindow[]): Draft[] {
  return windows.map((w) => ({
    key: nextKey++,
    day: w.dayOfWeek,
    start: toTimeInput(w.startTime),
    end: toTimeInput(w.endTime),
    active: w.isActive,
  }));
}

/** Problem with a day's windows, if any: an end before its start, or two active windows overlapping. */
function dayProblem(windows: Draft[]): 'order' | 'overlap' | null {
  if (windows.some((w) => !w.start || !w.end || w.end <= w.start)) return 'order';
  const active = windows.filter((w) => w.active).sort((a, b) => a.start.localeCompare(b.start));
  for (let i = 1; i < active.length; i++) {
    const prev = active[i - 1];
    const cur = active[i];
    if (prev && cur && cur.start < prev.end) return 'overlap';
  }
  return null;
}

function WeeklyHoursForm({ initial }: { initial: AvailabilityWindow[] }) {
  const { t } = useTranslation();
  const save = useSaveAvailability();
  const [drafts, setDrafts] = useState(() => toDrafts(initial));
  const problems = new Map(
    WEEK_DAYS.map((d) => [d, dayProblem(drafts.filter((w) => w.day === d))]),
  );
  const invalid = [...problems.values()].some(Boolean);

  const change = (key: number, patch: Partial<Draft>) => {
    setDrafts((current) => current.map((w) => (w.key === key ? { ...w, ...patch } : w)));
  };

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (invalid) return;
        save.mutate(
          drafts.map((w) => ({
            dayOfWeek: w.day,
            startTime: fromTimeInput(w.start),
            endTime: fromTimeInput(w.end),
            isActive: w.active,
          })),
          {
            onSuccess: () => toast.success(t('consultations.schedule.saved')),
            onError: (error) => toast.error(errorMessage(t, error)),
          },
        );
      }}
    >
      {WEEK_DAYS.map((day) => {
        const windows = drafts.filter((w) => w.day === day);
        const problem = problems.get(day);
        return (
          <div key={day} className="grid gap-2 border-b pb-3 last:border-0 md:grid-cols-[8rem_1fr]">
            <div className="pt-2 text-sm font-medium">{t(`consultations.days.${day}`)}</div>
            <div className="flex flex-col gap-2">
              {windows.length === 0 && (
                <p className="pt-2 text-sm text-muted-foreground">
                  {t('consultations.schedule.closed')}
                </p>
              )}
              {windows.map((w) => (
                <div key={w.key} className="flex flex-wrap items-center gap-2">
                  <Input
                    type="time"
                    step={300}
                    value={w.start}
                    aria-label={t('consultations.schedule.start')}
                    className="w-32"
                    onChange={(e) => {
                      change(w.key, { start: e.target.value });
                    }}
                  />
                  <span className="text-muted-foreground">–</span>
                  <Input
                    type="time"
                    step={300}
                    value={w.end}
                    aria-label={t('consultations.schedule.end')}
                    className="w-32"
                    onChange={(e) => {
                      change(w.key, { end: e.target.value });
                    }}
                  />
                  <label className="flex items-center gap-2 text-sm">
                    <Switch
                      checked={w.active}
                      onCheckedChange={(checked) => {
                        change(w.key, { active: checked });
                      }}
                    />
                    {t('consultations.schedule.active')}
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t('consultations.schedule.remove')}
                    onClick={() => {
                      setDrafts((current) => current.filter((x) => x.key !== w.key));
                    }}
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
              {problem && (
                <p className="text-xs text-destructive" role="alert">
                  {t(`consultations.schedule.problem.${problem}`)}
                </p>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-fit"
                disabled={windows.length >= 6}
                onClick={() => {
                  const last = windows.at(-1);
                  setDrafts((current) => [
                    ...current,
                    {
                      key: nextKey++,
                      day,
                      start: last ? last.end : '10:00',
                      end: last ? (last.end < '22:00' ? '23:00' : '23:55') : '19:00',
                      active: true,
                    },
                  ]);
                }}
              >
                <Plus /> {t('consultations.schedule.addWindow')}
              </Button>
            </div>
          </div>
        );
      })}
      <div className="flex gap-2">
        <Button type="submit" disabled={invalid || save.isPending}>
          {save.isPending && <Loader2 className="animate-spin" />}
          {t('common.save')}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setDrafts(toDrafts(initial));
          }}
        >
          {t('common.discard')}
        </Button>
      </div>
    </form>
  );
}

// ---------- Blocked time ----------

function BlockedTime() {
  const { t } = useTranslation();
  const blocked = useBlockedPeriods();
  const create = useCreateBlockedPeriod();
  const remove = useDeleteBlockedPeriod();
  const today = todayIst();
  const [start, setStart] = useState(`${today}T00:00`);
  const [end, setEnd] = useState(`${addDays(today, 1)}T00:00`);
  const [reason, setReason] = useState('');
  const invalid = !start || !end || end <= start;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('consultations.schedule.blockedTitle')}</CardTitle>
        <CardDescription>{t('consultations.schedule.blockedDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (invalid) return;
            create.mutate(
              {
                startAt: istLocalToIso(start),
                endAt: istLocalToIso(end),
                reason: reason.trim() || null,
              },
              {
                onSuccess: (result) => {
                  if (result.overlappingBookings.length > 0) {
                    toast.warning(
                      t('consultations.schedule.blockedOverlap', {
                        count: result.overlappingBookings.length,
                      }),
                    );
                  } else {
                    toast.success(t('consultations.schedule.blockedSaved'));
                  }
                  setReason('');
                },
                onError: (error) => toast.error(errorMessage(t, error)),
              },
            );
          }}
        >
          <Field id="block-start" label={t('consultations.schedule.blockFrom')}>
            <Input
              id="block-start"
              type="datetime-local"
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
              }}
            />
          </Field>
          <Field
            id="block-end"
            label={t('consultations.schedule.blockTo')}
            error={invalid ? t('consultations.schedule.blockOrder') : undefined}
          >
            <Input
              id="block-end"
              type="datetime-local"
              value={end}
              min={start}
              aria-invalid={invalid}
              onChange={(e) => {
                setEnd(e.target.value);
              }}
            />
          </Field>
          <Field id="block-reason" label={t('consultations.schedule.blockReason')}>
            <Input
              id="block-reason"
              value={reason}
              maxLength={200}
              className="w-56"
              onChange={(e) => {
                setReason(e.target.value);
              }}
            />
          </Field>
          <Button type="submit" disabled={invalid || create.isPending}>
            {create.isPending && <Loader2 className="animate-spin" />}
            {t('consultations.schedule.block')}
          </Button>
        </form>
        <p className="text-xs text-muted-foreground">{t('consultations.schedule.istNote')}</p>

        {blocked.isPending ? (
          <LoadingBlock rows={2} />
        ) : blocked.isError ? (
          <ErrorState error={blocked.error} onRetry={() => void blocked.refetch()} />
        ) : blocked.data.length === 0 ? (
          <EmptyState>{t('consultations.schedule.noBlocked')}</EmptyState>
        ) : (
          <ul className="flex flex-col divide-y rounded-lg border">
            {blocked.data.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                <div>
                  <div className="font-medium tabular-nums">
                    {formatDateTime(b.startAt)} – {formatDateTime(b.endAt)}
                  </div>
                  {b.reason && <div className="text-muted-foreground">{b.reason}</div>}
                </div>
                <ConfirmDialog
                  trigger={
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('consultations.schedule.unblock')}
                    >
                      <Trash2 />
                    </Button>
                  }
                  title={t('consultations.schedule.unblockTitle')}
                  description={t('consultations.schedule.unblockText')}
                  confirmLabel={t('consultations.schedule.unblock')}
                  onConfirm={() => {
                    remove.mutate(b.id, {
                      onSuccess: () => toast.success(t('consultations.schedule.unblocked')),
                      onError: (error) => toast.error(errorMessage(t, error)),
                    });
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
