import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { Field } from '@/components/common/Field';
import { PageHeader } from '@/components/common/PageHeader';
import { ErrorState, LoadingBlock } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { PhotoField } from '@/features/astrologer/PhotoField';
import {
  CONSULTATION_LANGUAGES,
  useAstrologer,
  useUpdateAstrologer,
  type Astrologer,
} from '@/features/astrologer/api';
import { applyFieldErrors, errorMessage } from '@/lib/errors';
import { fieldError } from '@/lib/forms';

const schema = z.object({
  displayNameEn: z
    .string()
    .trim()
    .min(2, 'validation.nameLength')
    .max(100, 'validation.nameLength'),
  displayNameHi: z
    .string()
    .trim()
    .min(2, 'validation.nameLength')
    .max(100, 'validation.nameLength'),
  bioEn: z.string().max(4000, 'validation.bioLength'),
  bioHi: z.string().max(4000, 'validation.bioLength'),
  photoUrl: z.string().nullable(),
  languages: z.array(z.string()).min(1, 'validation.languages').max(10, 'validation.languages'),
});
type Values = z.infer<typeof schema>;
const FIELDS = [
  'displayNameEn',
  'displayNameHi',
  'bioEn',
  'bioHi',
  'photoUrl',
  'languages',
] as const;

export function AstrologerPage() {
  const { t } = useTranslation();
  const astrologer = useAstrologer();

  return (
    <>
      <PageHeader title={t('astrologer.title')} description={t('astrologer.description')} />
      {astrologer.isPending ? (
        <LoadingBlock rows={8} />
      ) : astrologer.isError ? (
        <ErrorState error={astrologer.error} onRetry={() => void astrologer.refetch()} />
      ) : (
        <AstrologerForm astrologer={astrologer.data} />
      )}
    </>
  );
}

function AstrologerForm({ astrologer }: { astrologer: Astrologer }) {
  const { t } = useTranslation();
  const update = useUpdateAstrologer();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      displayNameEn: astrologer.displayNameEn,
      displayNameHi: astrologer.displayNameHi,
      bioEn: astrologer.bioEn ?? '',
      bioHi: astrologer.bioHi ?? '',
      photoUrl: astrologer.photoUrl,
      languages: astrologer.languages,
    },
  });
  const { errors, isDirty } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    update.mutate(
      {
        ...values,
        bioEn: values.bioEn.trim() || null,
        bioHi: values.bioHi.trim() || null,
      },
      {
        onSuccess: (saved) => {
          form.reset({
            displayNameEn: saved.displayNameEn,
            displayNameHi: saved.displayNameHi,
            bioEn: saved.bioEn ?? '',
            bioHi: saved.bioHi ?? '',
            photoUrl: saved.photoUrl,
            languages: saved.languages,
          });
          toast.success(t('common.saved'));
        },
        onError: (error) => {
          applyFieldErrors(error, form.setError, FIELDS);
          toast.error(errorMessage(t, error));
        },
      },
    );
  });

  return (
    <form noValidate onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{t('astrologer.photo')}</CardTitle>
        </CardHeader>
        <CardContent>
          <Controller
            control={form.control}
            name="photoUrl"
            render={({ field }) => (
              <PhotoField
                value={field.value}
                onChange={(url) => {
                  field.onChange(url);
                }}
              />
            )}
          />
          {errors.photoUrl && (
            <p className="mt-2 text-xs text-destructive">{fieldError(t, errors.photoUrl)}</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('astrologer.nameAndBio')}</CardTitle>
          <CardDescription>{t('astrologer.nameAndBioHint')}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <Field
            id="displayNameEn"
            label={t('astrologer.nameEn')}
            error={fieldError(t, errors.displayNameEn)}
          >
            <Input
              id="displayNameEn"
              aria-invalid={!!errors.displayNameEn}
              {...form.register('displayNameEn')}
            />
          </Field>
          <Field
            id="displayNameHi"
            label={t('astrologer.nameHi')}
            error={fieldError(t, errors.displayNameHi)}
          >
            <Input
              id="displayNameHi"
              lang="hi"
              aria-invalid={!!errors.displayNameHi}
              {...form.register('displayNameHi')}
            />
          </Field>
          <Field id="bioEn" label={t('astrologer.bioEn')} error={fieldError(t, errors.bioEn)}>
            <Textarea
              id="bioEn"
              rows={7}
              aria-invalid={!!errors.bioEn}
              {...form.register('bioEn')}
            />
          </Field>
          <Field id="bioHi" label={t('astrologer.bioHi')} error={fieldError(t, errors.bioHi)}>
            <Textarea
              id="bioHi"
              lang="hi"
              rows={7}
              aria-invalid={!!errors.bioHi}
              {...form.register('bioHi')}
            />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('astrologer.languages')}</CardTitle>
          <CardDescription>{t('astrologer.languagesHint')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Controller
            control={form.control}
            name="languages"
            render={({ field }) => (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {CONSULTATION_LANGUAGES.map((code) => {
                  const checked = field.value.includes(code);
                  return (
                    <div key={code} className="flex items-center gap-2">
                      <Checkbox
                        id={`lang-${code}`}
                        checked={checked}
                        onCheckedChange={(next) => {
                          field.onChange(
                            next === true
                              ? [...field.value, code]
                              : field.value.filter((value) => value !== code),
                          );
                        }}
                      />
                      <Label htmlFor={`lang-${code}`} className="font-normal">
                        {t(`languageNames.${code}`)}
                      </Label>
                    </div>
                  );
                })}
              </div>
            )}
          />
          {errors.languages && (
            <p className="mt-3 text-xs text-destructive">{fieldError(t, errors.languages)}</p>
          )}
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
