import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Send, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Field } from '@/components/common/Field';
import { PageHeader } from '@/components/common/PageHeader';
import { Pagination } from '@/components/common/Pagination';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states';
import { Badge } from '@/components/ui/badge';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import {
  ANNOUNCEMENTS_PAGE_SIZE,
  useAnnouncements,
  usePreviewAnnouncement,
  useSendAnnouncement,
  type AnnouncementPreview,
  type AnnouncementRequest,
} from '@/features/announcements/api';
import {
  ANNOUNCEMENT_FIELDS,
  BODY_MAX,
  DEFAULT_VALUES,
  TITLE_MAX,
  announcementSchema,
  toRequest,
  type AnnouncementValues,
} from '@/features/announcements/schema';
import { applyFieldErrors, errorMessage } from '@/lib/errors';
import { fieldError } from '@/lib/forms';
import { formatDateTime } from '@/lib/format';

export function AnnouncementsPage() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t('announcements.title')} description={t('announcements.description')} />
      <div className="flex flex-col gap-4">
        <Composer />
        <History />
      </div>
    </>
  );
}

function Composer() {
  const { t } = useTranslation();
  const preview = usePreviewAnnouncement();
  const send = useSendAnnouncement();
  const [previewed, setPreviewed] = useState<{
    request: AnnouncementRequest;
    counts: AnnouncementPreview;
  } | null>(null);

  const form = useForm<AnnouncementValues>({
    resolver: zodResolver(announcementSchema),
    defaultValues: DEFAULT_VALUES,
  });
  const { errors } = form.formState;
  const audience = useWatch({ control: form.control, name: 'audience' });
  const category = useWatch({ control: form.control, name: 'category' });
  const values = useWatch({ control: form.control });

  // Any edit after a preview makes it stale: the confirmation must match what is sent.
  const request = announcementSchema.safeParse(values).success
    ? toRequest(announcementSchema.parse(values))
    : null;
  const current =
    previewed && request && JSON.stringify(previewed.request) === JSON.stringify(request)
      ? previewed
      : null;

  const onPreview = form.handleSubmit((submitted) => {
    const body = toRequest(submitted);
    preview.mutate(body, {
      onSuccess: (counts) => {
        setPreviewed({ request: body, counts });
      },
      onError: (error) => {
        applyFieldErrors(error, form.setError, ANNOUNCEMENT_FIELDS);
        toast.error(errorMessage(t, error));
      },
    });
  });

  const onSend = () => {
    if (!current) return;
    send.mutate(current.request, {
      onSuccess: (sent) => {
        toast.success(t('announcements.sent', { count: sent.recipientCount }));
        form.reset(DEFAULT_VALUES);
        setPreviewed(null);
        preview.reset();
      },
      onError: (error) => {
        toast.error(errorMessage(t, error));
      },
    });
  };

  const counter = (value: string | undefined, max: number) =>
    `${String(value?.length ?? 0)}/${String(max)}`;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('announcements.compose')}</CardTitle>
        <CardDescription>{t('announcements.composeHint')}</CardDescription>
      </CardHeader>
      <CardContent>
        <form noValidate onSubmit={(e) => void onPreview(e)} className="flex flex-col gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Field
              id="ann-title-en"
              label={t('announcements.titleEn')}
              hint={counter(values.titleEn, TITLE_MAX)}
              error={fieldError(t, errors.titleEn)}
            >
              <Input
                id="ann-title-en"
                maxLength={TITLE_MAX + 20}
                aria-invalid={!!errors.titleEn}
                {...form.register('titleEn')}
              />
            </Field>
            <Field
              id="ann-title-hi"
              label={t('announcements.titleHi')}
              hint={counter(values.titleHi, TITLE_MAX)}
              error={fieldError(t, errors.titleHi)}
            >
              <Input
                id="ann-title-hi"
                lang="hi"
                maxLength={TITLE_MAX + 20}
                aria-invalid={!!errors.titleHi}
                {...form.register('titleHi')}
              />
            </Field>
            <Field
              id="ann-body-en"
              label={t('announcements.bodyEn')}
              hint={counter(values.bodyEn, BODY_MAX)}
              error={fieldError(t, errors.bodyEn)}
            >
              <Textarea
                id="ann-body-en"
                rows={3}
                aria-invalid={!!errors.bodyEn}
                {...form.register('bodyEn')}
              />
            </Field>
            <Field
              id="ann-body-hi"
              label={t('announcements.bodyHi')}
              hint={counter(values.bodyHi, BODY_MAX)}
              error={fieldError(t, errors.bodyHi)}
            >
              <Textarea
                id="ann-body-hi"
                lang="hi"
                rows={3}
                aria-invalid={!!errors.bodyHi}
                {...form.register('bodyHi')}
              />
            </Field>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <Field id="ann-audience" label={t('announcements.audience')}>
              <Controller
                control={form.control}
                name="audience"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="ann-audience" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t('announcements.audiences.all')}</SelectItem>
                      <SelectItem value="language">
                        {t('announcements.audiences.language')}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            {audience === 'language' && (
              <Field id="ann-language" label={t('announcements.language')}>
                <Controller
                  control={form.control}
                  name="language"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="ann-language" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="hi">{t('languages.hi')}</SelectItem>
                        <SelectItem value="en">{t('languages.en')}</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
            )}
            <Field
              id="ann-category"
              label={t('announcements.category')}
              hint={t(`announcements.categoryHint.${category}`)}
            >
              <Controller
                control={form.control}
                name="category"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="ann-category" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="updates">
                        {t('announcements.categories.updates')}
                      </SelectItem>
                      <SelectItem value="marketing">
                        {t('announcements.categories.marketing')}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>

          <div>
            <Button type="submit" variant="outline" disabled={preview.isPending}>
              {preview.isPending && <Loader2 className="animate-spin" />}
              {t('announcements.previewAction')}
            </Button>
          </div>
        </form>

        {current && (
          <div className="mt-6 flex flex-col gap-4 border-t pt-6" aria-live="polite">
            <h3 className="text-sm font-medium">{t('announcements.previewTitle')}</h3>
            <div className="grid gap-4 md:grid-cols-2">
              <PhoneCard lang="en" title={current.request.titleEn} body={current.request.bodyEn} />
              <PhoneCard lang="hi" title={current.request.titleHi} body={current.request.bodyHi} />
            </div>
            <dl className="grid gap-3 sm:grid-cols-4">
              <Stat label={t('announcements.stats.matching')} value={current.counts.matching} />
              <Stat label={t('announcements.stats.recipients')} value={current.counts.recipients} />
              <Stat label={t('announcements.stats.optedOut')} value={current.counts.optedOut} />
              <Stat label={t('announcements.stats.devices')} value={current.counts.devices} />
            </dl>
            <div>
              <ConfirmDialog
                trigger={
                  <Button disabled={send.isPending || current.counts.recipients === 0}>
                    {send.isPending ? <Loader2 className="animate-spin" /> : <Send />}
                    {t('announcements.send')}
                  </Button>
                }
                title={t('announcements.confirmTitle')}
                description={t('announcements.confirmBody', {
                  recipients: current.counts.recipients,
                  devices: current.counts.devices,
                })}
                confirmLabel={t('announcements.confirmSend')}
                onConfirm={onSend}
              />
              {current.counts.recipients === 0 && (
                <p className="mt-2 text-xs text-muted-foreground">{t('announcements.nobody')}</p>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-xl font-semibold">{value}</dd>
    </div>
  );
}

/** How the push looks on a phone, in one language. */
function PhoneCard({ lang, title, body }: { lang: 'en' | 'hi'; title: string; body: string }) {
  const { t } = useTranslation();
  return (
    <div className="rounded-xl border bg-muted/40 p-3">
      <p className="mb-2 text-xs text-muted-foreground">{t(`languages.${lang}`)}</p>
      <div lang={lang} className="flex gap-3 rounded-lg bg-background p-3 shadow-sm">
        <Smartphone className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{title}</p>
          <p className="text-sm text-muted-foreground">{body}</p>
        </div>
      </div>
    </div>
  );
}

function History() {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const history = useAnnouncements(page);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('announcements.history')}</CardTitle>
      </CardHeader>
      <CardContent>
        {history.isPending ? (
          <LoadingBlock rows={4} />
        ) : history.isError ? (
          <ErrorState error={history.error} onRetry={() => void history.refetch()} />
        ) : history.data.items.length === 0 ? (
          <EmptyState>{t('announcements.empty')}</EmptyState>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('announcements.columns.sent')}</TableHead>
                  <TableHead>{t('announcements.columns.message')}</TableHead>
                  <TableHead className="hidden md:table-cell">
                    {t('announcements.columns.audience')}
                  </TableHead>
                  <TableHead className="text-right">{t('announcements.columns.reach')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.data.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="whitespace-nowrap">
                      <div>{formatDateTime(item.sentAt)}</div>
                      <div className="text-xs text-muted-foreground">{item.sentBy ?? '—'}</div>
                    </TableCell>
                    <TableCell className="max-w-sm">
                      <div className="truncate font-medium">{item.titleEn}</div>
                      <div lang="hi" className="truncate text-xs text-muted-foreground">
                        {item.titleHi}
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <div className="flex flex-wrap gap-1">
                        <Badge variant="secondary">
                          {item.audience === 'language' && item.language
                            ? t(`languages.${item.language}`)
                            : t('announcements.audiences.all')}
                        </Badge>
                        <Badge variant="outline">
                          {t(`announcements.categories.${item.category}`)}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      {t('announcements.reach', {
                        recipients: item.recipientCount,
                        devices: item.pushCount,
                      })}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination
              page={page}
              pageSize={ANNOUNCEMENTS_PAGE_SIZE}
              totalCount={history.data.totalCount}
              onPageChange={setPage}
            />
          </>
        )}
      </CardContent>
    </Card>
  );
}
