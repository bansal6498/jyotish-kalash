import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Field } from '@/components/common/Field';
import { PageHeader } from '@/components/common/PageHeader';
import { ErrorState, LoadingBlock } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useSettings, useUpdateSettings, type AppSettings } from '@/features/settings/api';
import {
  SETTINGS_FIELDS,
  settingsSchema,
  toFormValues,
  toRequest,
  type SettingsValues,
} from '@/features/settings/schema';
import { applyFieldErrors, errorMessage } from '@/lib/errors';
import { fieldError } from '@/lib/forms';

export function SettingsPage() {
  const { t } = useTranslation();
  const settings = useSettings();

  return (
    <>
      <PageHeader title={t('settings.title')} description={t('settings.description')} />
      {settings.isPending ? (
        <LoadingBlock rows={8} />
      ) : settings.isError ? (
        <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
      ) : (
        <SettingsForm settings={settings.data} />
      )}
    </>
  );
}

function SettingsForm({ settings }: { settings: AppSettings }) {
  const { t } = useTranslation();
  const update = useUpdateSettings();
  const form = useForm<SettingsValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: toFormValues(settings),
  });
  const { errors, isDirty } = form.formState;
  const maintenance = useWatch({ control: form.control, name: 'maintenanceEnabled' });

  const onSubmit = form.handleSubmit((values) => {
    update.mutate(toRequest(values), {
      onSuccess: (saved) => {
        form.reset(toFormValues(saved));
        toast.success(t('common.saved'));
      },
      onError: (error) => {
        applyFieldErrors(error, form.setError, SETTINGS_FIELDS);
        toast.error(errorMessage(t, error));
      },
    });
  });

  const text = (
    name: Exclude<keyof SettingsValues, 'maintenanceEnabled'>,
    label: string,
    props: React.ComponentProps<'input'> = {},
  ) => (
    <Field id={name} label={label} error={fieldError(t, errors[name])}>
      <Input id={name} aria-invalid={!!errors[name]} {...props} {...form.register(name)} />
    </Field>
  );

  return (
    <form noValidate onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{t('settings.support')}</CardTitle>
          <CardDescription>{t('settings.supportHint')}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          {text('supportPhone', t('settings.supportPhone'), {
            type: 'tel',
            placeholder: '98765 43210',
          })}
          {text('supportWhatsApp', t('settings.supportWhatsApp'), {
            type: 'tel',
            placeholder: '98765 43210',
          })}
          {text('supportEmail', t('settings.supportEmail'), {
            type: 'email',
            placeholder: 'support@example.com',
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.links')}</CardTitle>
          <CardDescription>{t('settings.linksHint')}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {text('playStoreUrl', t('settings.playStoreUrl'), {
            type: 'url',
            placeholder: 'https://play.google.com/…',
          })}
          {text('websiteUrl', t('settings.websiteUrl'), { type: 'url', placeholder: 'https://' })}
          {text('privacyPolicyUrl', t('settings.privacyPolicyUrl'), {
            type: 'url',
            placeholder: 'https://',
          })}
          {text('termsUrl', t('settings.termsUrl'), { type: 'url', placeholder: 'https://' })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.receipts')}</CardTitle>
          <CardDescription>{t('settings.receiptsHint')}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          {text('invoiceLegalName', t('settings.invoiceLegalName'))}
          {text('invoiceAddress', t('settings.invoiceAddress'))}
          {text('gstin', t('settings.gstin'), { placeholder: '09ABCDE1234F1Z5' })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.shipping')}</CardTitle>
          <CardDescription>{t('settings.shippingHint')}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          {text('shopShippingRupees', t('settings.shopShippingRupees'), { inputMode: 'decimal' })}
          {text('shopFreeShippingFromRupees', t('settings.shopFreeShippingFromRupees'), {
            inputMode: 'decimal',
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.appVersion')}</CardTitle>
          <CardDescription>{t('settings.minAppVersionHint')}</CardDescription>
        </CardHeader>
        <CardContent className="max-w-xs">
          {text('minAppVersion', t('settings.minAppVersion'), { placeholder: '1.0.0' })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.maintenance')}</CardTitle>
          <CardDescription>{t('settings.maintenanceHint')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Controller
            control={form.control}
            name="maintenanceEnabled"
            render={({ field }) => (
              <div className="flex items-center gap-3">
                <Switch
                  id="maintenanceEnabled"
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
                <Label htmlFor="maintenanceEnabled">{t('settings.maintenanceEnabled')}</Label>
              </div>
            )}
          />
          {maintenance && (
            <p role="status" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
              {t('settings.maintenanceWarning')}
            </p>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            <Field
              id="maintenanceMessageEn"
              label={t('settings.maintenanceMessageEn')}
              error={fieldError(t, errors.maintenanceMessageEn)}
            >
              <Textarea
                id="maintenanceMessageEn"
                rows={3}
                aria-invalid={!!errors.maintenanceMessageEn}
                {...form.register('maintenanceMessageEn')}
              />
            </Field>
            <Field
              id="maintenanceMessageHi"
              label={t('settings.maintenanceMessageHi')}
              error={fieldError(t, errors.maintenanceMessageHi)}
            >
              <Textarea
                id="maintenanceMessageHi"
                lang="hi"
                rows={3}
                aria-invalid={!!errors.maintenanceMessageHi}
                {...form.register('maintenanceMessageHi')}
              />
            </Field>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          disabled={!isDirty || update.isPending}
          onClick={() => {
            form.reset();
          }}
        >
          {t('common.discard')}
        </Button>
        <Button type="submit" disabled={!isDirty || update.isPending}>
          {update.isPending && <Loader2 className="animate-spin" />}
          {t('common.save')}
        </Button>
      </div>
    </form>
  );
}
