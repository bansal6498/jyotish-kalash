import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import type { ParseKeys } from 'i18next';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { Field } from '@/components/common/Field';
import { ErrorState, LoadingBlock } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  useBookingSettings,
  useSaveBookingSettings,
  type BookingSettings,
  type LatePaymentPolicy,
} from '@/features/consultations/api';
import { applyFieldErrors, errorMessage } from '@/lib/errors';
import { fieldError } from '@/lib/forms';

const int = (min: number, max: number) =>
  z.coerce
    .number<string | number>()
    .int('consultations.rules.range')
    .min(min, 'consultations.rules.range')
    .max(max, 'consultations.rules.range');

type NumberRule = Exclude<keyof BookingSettings, 'latePaymentPolicy'>;

const LATE_PAYMENT_POLICIES: readonly LatePaymentPolicy[] = ['reconfirmIfFree', 'refund'];

/** Same limits as the API. */
const LIMITS = {
  bufferMinutes: [0, 120],
  minNoticeHours: [0, 168],
  maxDaysAhead: [1, 90],
  holdMinutes: [5, 60],
  cancelBeforeHours: [0, 168],
  rescheduleBeforeHours: [0, 168],
  maxReschedules: [0, 5],
} as const satisfies Record<NumberRule, readonly [number, number]>;

const FIELDS = Object.keys(LIMITS) as NumberRule[];

const schema = z.object({
  ...(Object.fromEntries(FIELDS.map((f) => [f, int(LIMITS[f][0], LIMITS[f][1])])) as Record<
    NumberRule,
    ReturnType<typeof int>
  >),
  latePaymentPolicy: z.enum(['reconfirmIfFree', 'refund']),
});
type Values = z.input<typeof schema>;

export function RulesForm() {
  const { t } = useTranslation();
  const settings = useBookingSettings();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('consultations.rules.title')}</CardTitle>
        <CardDescription>{t('consultations.rules.description')}</CardDescription>
      </CardHeader>
      <CardContent>
        {settings.isPending ? (
          <LoadingBlock rows={7} />
        ) : settings.isError ? (
          <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
        ) : (
          <RulesFields key={JSON.stringify(settings.data)} initial={settings.data} />
        )}
      </CardContent>
    </Card>
  );
}

function RulesFields({ initial }: { initial: BookingSettings }) {
  const { t } = useTranslation();
  const save = useSaveBookingSettings();
  const form = useForm<Values, unknown, BookingSettings>({
    resolver: zodResolver(schema),
    defaultValues: initial,
  });
  const { errors, isDirty } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    save.mutate(values, {
      onSuccess: () => toast.success(t('consultations.rules.saved')),
      onError: (error) => {
        applyFieldErrors(error, form.setError, [...FIELDS, 'latePaymentPolicy']);
        toast.error(errorMessage(t, error));
      },
    });
  });

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => void onSubmit(e)}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FIELDS.map((f) => (
          <Field
            key={f}
            id={`rule-${f}`}
            label={t(`consultations.rules.${f}` as ParseKeys)}
            hint={t(`consultations.rules.${f}Hint` as ParseKeys, {
              min: LIMITS[f][0],
              max: LIMITS[f][1],
            })}
            error={
              errors[f]
                ? t('consultations.rules.range', { min: LIMITS[f][0], max: LIMITS[f][1] })
                : fieldError(t, undefined)
            }
          >
            <Input
              id={`rule-${f}`}
              type="number"
              min={LIMITS[f][0]}
              max={LIMITS[f][1]}
              {...form.register(f)}
              aria-invalid={!!errors[f]}
            />
          </Field>
        ))}
        <Field
          id="rule-latePaymentPolicy"
          label={t('consultations.rules.latePaymentPolicy')}
          hint={t('consultations.rules.latePaymentPolicyHint')}
        >
          <Controller
            control={form.control}
            name="latePaymentPolicy"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="rule-latePaymentPolicy" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LATE_PAYMENT_POLICIES.map((policy) => (
                    <SelectItem key={policy} value={policy}>
                      {t(`consultations.rules.latePayment.${policy}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">{t('consultations.rules.note')}</p>
      <div className="flex gap-2">
        <Button type="submit" disabled={!isDirty || save.isPending}>
          {save.isPending && <Loader2 className="animate-spin" />}
          {t('common.save')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!isDirty}
          onClick={() => {
            form.reset(initial);
          }}
        >
          {t('common.discard')}
        </Button>
      </div>
    </form>
  );
}
