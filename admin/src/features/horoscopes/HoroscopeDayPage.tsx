import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Copy,
  RefreshCw,
  Save,
  Send,
  TriangleAlert,
  Undo2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useBlocker, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { PageHeader } from '@/components/common/PageHeader';
import { ErrorState, LoadingBlock } from '@/components/common/states';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ContentEditor } from '@/features/horoscopes/ContentEditor';
import { contentProblems, parseIssue, type ContentPair } from '@/features/horoscopes/content';
import {
  HOROSCOPE_MAX_LENGTH,
  formatPeriod,
  horoscopeEditorPath,
  isHoroscopePeriod,
  shiftPeriod,
  useHoroscopeDay,
  useHoroscopeDayActions,
  type AdminHoroscope,
  type AdminHoroscopeDay,
  type HoroscopePeriod,
} from '@/features/horoscopes/api';
import { currentLocale } from '@/i18n';
import type { ZodiacSign } from '@/features/kundli/types';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, istLocalToIso } from '@/lib/format';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Per-period labels; the editor is shared by days, months and years. */
const PERIOD_TEXT = {
  daily: {
    title: 'horoscopes.dayTitle',
    previous: 'horoscopes.previousDay',
    next: 'horoscopes.nextDay',
    copy: 'horoscopes.copyPrevious',
    copied: 'horoscopes.copied',
    publishTitle: 'horoscopes.publishTitle',
    unpublishDescription: 'horoscopes.unpublishDescription',
  },
  monthly: {
    title: 'horoscopes.monthTitle',
    previous: 'horoscopes.previousMonth',
    next: 'horoscopes.nextMonth',
    copy: 'horoscopes.copyPreviousMonth',
    copied: 'horoscopes.copiedMonth',
    publishTitle: 'horoscopes.publishTitleMonth',
    unpublishDescription: 'horoscopes.unpublishDescriptionMonth',
  },
  yearly: {
    title: 'horoscopes.yearTitle',
    previous: 'horoscopes.previousYear',
    next: 'horoscopes.nextYear',
    copy: 'horoscopes.copyPreviousYear',
    copied: 'horoscopes.copiedYear',
    publishTitle: 'horoscopes.publishTitleYear',
    unpublishDescription: 'horoscopes.unpublishDescriptionYear',
  },
} as const;

/** Where "Calendar" goes back to: the view that shows this day, month or year. */
function calendarPath(period: HoroscopePeriod, date: string): string {
  if (period === 'monthly') return `/horoscopes?period=monthly&year=${date.slice(0, 4)}`;
  if (period === 'yearly') return '/horoscopes?period=yearly';
  return `/horoscopes?month=${date.slice(0, 7)}`;
}

interface Draft {
  textEn: string;
  textHi: string;
}

/** The sign's sections in both languages, when it has them (generated, or edited section by section). */
function contentOf(sign: AdminHoroscope): ContentPair | null {
  return sign.contentEn && sign.contentHi ? { en: sign.contentEn, hi: sign.contentHi } : null;
}

const sameContent = (a: ContentPair, b: ContentPair) => JSON.stringify(a) === JSON.stringify(b);

export function HoroscopeDayPage() {
  const { t } = useTranslation();
  const { date = '' } = useParams();
  const [params] = useSearchParams();
  const periodParam = params.get('period');
  const period: HoroscopePeriod = isHoroscopePeriod(periodParam) ? periodParam : 'daily';
  const valid = DATE_PATTERN.test(date);

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link to={calendarPath(period, date)}>
          <ArrowLeft />
          {t('horoscopes.backToCalendar')}
        </Link>
      </Button>
      {valid ? (
        <DayLoader key={`${period}-${date}`} period={period} date={date} />
      ) : (
        <ErrorState error={null} />
      )}
    </>
  );
}

function DayLoader({ period, date }: { period: HoroscopePeriod; date: string }) {
  const day = useHoroscopeDay(period, date);
  if (day.isPending) return <LoadingBlock rows={8} />;
  if (day.isError) return <ErrorState error={day.error} onRetry={() => void day.refetch()} />;
  return <DayEditor period={period} day={day.data} />;
}

function DayEditor({ period, day }: { period: HoroscopePeriod; day: AdminHoroscopeDay }) {
  const { t } = useTranslation();
  const { date } = day;
  const text = PERIOD_TEXT[period];
  const actions = useHoroscopeDayActions(period, date);
  const [drafts, setDrafts] = useState<Partial<Record<ZodiacSign, Draft>>>({});
  const [contentDrafts, setContentDrafts] = useState<Partial<Record<ZodiacSign, ContentPair>>>({});
  const [savingAll, setSavingAll] = useState(false);
  const [now] = useState(() => Date.now());

  const dirtySigns = day.signs
    .filter((s) => {
      const d = drafts[s.sign];
      const c = contentDrafts[s.sign];
      const saved = contentOf(s);
      const textChanged = d !== undefined && (d.textEn !== s.textEn || d.textHi !== s.textHi);
      const contentChanged = c !== undefined && saved !== null && !sameContent(c, saved);
      return textChanged || contentChanged;
    })
    .map((s) => s.sign);
  const dirty = dirtySigns.length > 0;

  const blocker = useBlocker(dirty);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [dirty]);

  const published = day.signs.some((s) => s.status === 'published');
  const toReview = day.signs.filter((s) => s.status === 'needsReview').length;
  const publishAt = day.signs.find((s) => s.publishedAt)?.publishedAt ?? null;
  const live = published && publishAt !== null && Date.parse(publishAt) <= now;
  const missing = day.signs
    .filter((s) => !s.textEn.trim() || !s.textHi.trim())
    .map((s) => t(`astro.sign.${s.sign}`));

  const valueOf = (s: AdminHoroscope): Draft => drafts[s.sign] ?? s;
  const edit = (sign: ZodiacSign, patch: Partial<Draft>) => {
    setDrafts((current) => {
      const base = current[sign] ??
        day.signs.find((s) => s.sign === sign) ?? { textEn: '', textHi: '' };
      return { ...current, [sign]: { textEn: base.textEn, textHi: base.textHi, ...patch } };
    });
  };
  const clearDraft = (sign: ZodiacSign) => {
    setDrafts((current) =>
      Object.fromEntries(Object.entries(current).filter(([key]) => key !== sign)),
    );
    setContentDrafts((current) =>
      Object.fromEntries(Object.entries(current).filter(([key]) => key !== sign)),
    );
  };

  const saveSign = async (sign: ZodiacSign) => {
    const content = contentDrafts[sign];
    if (content) {
      if (contentProblems(content)) throw new Error(t('horoscopes.sectionsIncomplete'));
      await actions.saveContent.mutateAsync({ sign, contentEn: content.en, contentHi: content.hi });
      clearDraft(sign);
      return;
    }
    const draft = drafts[sign];
    if (!draft) return;
    await actions.save.mutateAsync({
      sign,
      textEn: draft.textEn.trim(),
      textHi: draft.textHi.trim(),
    });
    clearDraft(sign);
  };

  const onSaveSign = (sign: ZodiacSign) => {
    saveSign(sign).then(
      () => toast.success(t('common.saved')),
      (error: unknown) => toast.error(errorMessage(t, error)),
    );
  };

  const onSaveAll = async () => {
    setSavingAll(true);
    try {
      for (const sign of dirtySigns) await saveSign(sign);
      toast.success(t('common.saved'));
    } catch (error) {
      toast.error(errorMessage(t, error));
    } finally {
      setSavingAll(false);
    }
  };

  const onRegenerate = (sign: ZodiacSign) => {
    actions.regenerate.mutate(sign, {
      onSuccess: () => {
        clearDraft(sign);
        toast.success(t('horoscopes.regenerated', { sign: t(`astro.sign.${sign}`) }));
      },
      onError: (error) => toast.error(errorMessage(t, error)),
    });
  };

  const onCopy = () => {
    actions.copyPrevious.mutate(undefined, {
      onSuccess: () => toast.success(t(text.copied)),
      onError: (error) => toast.error(errorMessage(t, error)),
    });
  };

  const onUnpublish = () => {
    actions.unpublish.mutate(undefined, {
      onSuccess: () => toast.success(t('horoscopes.unpublished')),
      onError: (error) => toast.error(errorMessage(t, error)),
    });
  };

  const status = published
    ? live
      ? t('horoscopes.liveSince', { time: formatDateTime(publishAt) })
      : t('horoscopes.scheduledFor', { time: formatDateTime(publishAt) })
    : toReview > 0
      ? t('horoscopes.toReviewDescription', { count: toReview })
      : t('horoscopes.written', { count: 12 - missing.length });

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {t(text.title, { date: formatPeriod(period, date, currentLocale()) })}
            <Badge variant={published ? 'default' : toReview > 0 ? 'secondary' : 'outline'}>
              {published
                ? live
                  ? t('horoscopes.statusLive')
                  : t('horoscopes.statusScheduled')
                : toReview > 0
                  ? t('horoscopes.statusReview')
                  : t('horoscopes.statusDraft')}
            </Badge>
          </span>
        }
        description={status}
        actions={
          <>
            <Button asChild variant="outline" size="icon" aria-label={t(text.previous)}>
              <Link to={horoscopeEditorPath(period, shiftPeriod(period, date, -1))}>
                <ChevronLeft />
              </Link>
            </Button>
            <Button asChild variant="outline" size="icon" aria-label={t(text.next)}>
              <Link to={horoscopeEditorPath(period, shiftPeriod(period, date, 1))}>
                <ChevronRight />
              </Link>
            </Button>
          </>
        }
      />

      <div className="sticky top-0 z-10 -mx-1 mb-4 flex flex-wrap items-center gap-2 bg-background/95 px-1 py-2 backdrop-blur">
        <Button variant="outline" onClick={onCopy} disabled={actions.copyPrevious.isPending}>
          <Copy />
          {t(text.copy)}
        </Button>
        <Button onClick={() => void onSaveAll()} disabled={!dirty || savingAll}>
          <Save />
          {t('horoscopes.saveAll', { count: dirtySigns.length })}
        </Button>
        <span className="flex-1" />
        {published ? (
          <ConfirmDialog
            trigger={
              <Button variant="outline" disabled={actions.unpublish.isPending}>
                <Undo2 />
                {t('horoscopes.unpublish')}
              </Button>
            }
            title={t('horoscopes.unpublish')}
            description={t(text.unpublishDescription)}
            confirmLabel={t('horoscopes.unpublish')}
            destructive
            onConfirm={onUnpublish}
          />
        ) : null}
        <PublishDialog
          period={period}
          date={date}
          missing={missing}
          dirty={dirty}
          title={t(text.publishTitle)}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {day.signs.map((sign) => {
          const value = valueOf(sign);
          const isDirty = dirtySigns.includes(sign.sign);
          const signName = t(`astro.sign.${sign.sign}`);
          const savedContent = contentOf(sign);
          const regenerating =
            actions.regenerate.isPending && actions.regenerate.variables === sign.sign;
          return (
            <Card key={sign.sign}>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex flex-wrap items-center gap-2">
                  {signName}
                  {sign.status === 'needsReview' && (
                    <Badge className="bg-orange-500/15 text-orange-700 dark:text-orange-300">
                      {t('horoscopes.statusReview')}
                    </Badge>
                  )}
                  {sign.source === 'generated' && !sign.isTemplate && (
                    <Badge variant="outline" title={sign.generator ?? undefined}>
                      {t('horoscopes.sourceGenerated')}
                    </Badge>
                  )}
                  {sign.isTemplate && (
                    <Badge
                      className="bg-red-500/15 text-red-700 dark:text-red-300"
                      title={t('horoscopes.sourceTemplateHint')}
                    >
                      {t('horoscopes.sourceTemplate')}
                    </Badge>
                  )}
                  {isDirty && <Badge variant="secondary">{t('horoscopes.unsaved')}</Badge>}
                </CardTitle>
                <div className="flex items-center gap-1">
                  <ConfirmDialog
                    trigger={
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={actions.regenerate.isPending || sign.status === 'published'}
                        title={
                          sign.status === 'published' ? t('errors.horoscopePublished') : undefined
                        }
                        aria-label={t('horoscopes.regenerateSign', { sign: signName })}
                      >
                        <RefreshCw className={regenerating ? 'animate-spin' : undefined} />
                        {t('horoscopes.regenerate')}
                      </Button>
                    }
                    title={t('horoscopes.regenerateSign', { sign: signName })}
                    description={t('horoscopes.regenerateDescription')}
                    confirmLabel={t('horoscopes.regenerate')}
                    onConfirm={() => {
                      onRegenerate(sign.sign);
                    }}
                  />
                  <Button
                    size="sm"
                    variant={isDirty ? 'default' : 'ghost'}
                    disabled={!isDirty || actions.save.isPending || actions.saveContent.isPending}
                    onClick={() => {
                      onSaveSign(sign.sign);
                    }}
                  >
                    {t('horoscopes.saveSign')}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {sign.issues && sign.issues.length > 0 && (
                  <div className="rounded-md border border-orange-500/40 bg-orange-500/10 p-3 text-sm">
                    <p className="mb-1 flex items-center gap-1.5 font-medium">
                      <TriangleAlert className="size-4" />
                      {t('horoscopes.issuesTitle')}
                    </p>
                    <ul className="list-disc pl-5 text-muted-foreground">
                      {sign.issues.map((issue) => {
                        const { language, section, message } = parseIssue(issue);
                        return (
                          <li key={issue}>
                            {language && (
                              <span className="font-medium text-foreground">
                                {t(language === 'en' ? 'horoscopes.textEn' : 'horoscopes.textHi')}
                                {section &&
                                  ` · ${t(`horoscopes.section.${section}` as 'horoscopes.section.overview')}`}
                                {': '}
                              </span>
                            )}
                            {message}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
                {savedContent ? (
                  <ContentEditor
                    id={sign.sign}
                    period={period}
                    value={contentDrafts[sign.sign] ?? savedContent}
                    onChange={(next) => {
                      setContentDrafts((current) => ({ ...current, [sign.sign]: next }));
                    }}
                  />
                ) : (
                  <>
                    <TextField
                      id={`${sign.sign}-en`}
                      signName={t(`astro.sign.${sign.sign}`)}
                      label={t('horoscopes.textEn')}
                      lang="en"
                      value={value.textEn}
                      onChange={(textEn) => {
                        edit(sign.sign, { textEn });
                      }}
                    />
                    <TextField
                      id={`${sign.sign}-hi`}
                      signName={t(`astro.sign.${sign.sign}`)}
                      label={t('horoscopes.textHi')}
                      lang="hi"
                      value={value.textHi}
                      onChange={(textHi) => {
                        edit(sign.sign, { textHi });
                      }}
                    />
                  </>
                )}
                {sign.updatedAt && (
                  <p className="text-xs text-muted-foreground">
                    {t('horoscopes.lastSaved', { time: formatDateTime(sign.updatedAt) })}
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <AlertDialog open={blocker.state === 'blocked'}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('horoscopes.leaveTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('horoscopes.leaveDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => blocker.reset?.()}>
              {t('common.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => blocker.proceed?.()}>
              {t('horoscopes.leave')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function TextField({
  id,
  signName,
  label,
  lang,
  value,
  onChange,
}: {
  id: string;
  signName: string;
  label: string;
  lang: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const tooLong = value.length > HOROSCOPE_MAX_LENGTH;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <Label htmlFor={id}>
          <span className="sr-only">{signName}: </span>
          {label}
        </Label>
        <span
          className={tooLong ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}
          aria-live="polite"
        >
          {t('horoscopes.characters', { count: value.length, max: HOROSCOPE_MAX_LENGTH })}
        </span>
      </div>
      <Textarea
        id={id}
        lang={lang}
        rows={4}
        value={value}
        aria-invalid={tooLong || undefined}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
      {tooLong && <p className="text-xs text-destructive">{t('validation.horoscopeLength')}</p>}
    </div>
  );
}

function PublishDialog({
  period,
  date,
  missing,
  dirty,
  title,
}: {
  period: HoroscopePeriod;
  date: string;
  missing: string[];
  dirty: boolean;
  title: string;
}) {
  const { t } = useTranslation();
  const { publish } = useHoroscopeDayActions(period, date);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(`${date}T05:00`);
  const blocked = missing.length > 0 || dirty;

  const run = (publishAt: string | null) => {
    publish.mutate(publishAt, {
      onSuccess: () => {
        toast.success(
          publishAt
            ? t('horoscopes.scheduled', { time: formatDateTime(publishAt) })
            : t('horoscopes.published'),
        );
        setOpen(false);
      },
      onError: (error) => toast.error(errorMessage(t, error)),
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Send />
          {t('horoscopes.publish')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t('horoscopes.publishDescription')}</DialogDescription>
        </DialogHeader>
        {dirty && <p className="text-sm text-destructive">{t('horoscopes.saveFirst')}</p>}
        {missing.length > 0 && (
          <p className="text-sm text-destructive">
            {t('horoscopes.missing', { signs: missing.join(', ') })}
          </p>
        )}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="publish-at">{t('horoscopes.publishAt')}</Label>
          <Input
            id="publish-at"
            type="datetime-local"
            value={at}
            onChange={(event) => {
              setAt(event.target.value);
            }}
          />
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={blocked || !at || publish.isPending}
            onClick={() => {
              run(istLocalToIso(at));
            }}
          >
            {t('horoscopes.schedule')}
          </Button>
          <Button
            disabled={blocked || publish.isPending}
            onClick={() => {
              run(null);
            }}
          >
            {t('horoscopes.publishNow')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
