import { ExternalLink, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Field } from '@/components/common/Field';
import { ErrorState, LoadingBlock } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import {
  MEET_LINK_PATTERN,
  formatRupees,
  isOpen,
  useBooking,
  useBookingActions,
  type BookingDetail,
} from '@/features/consultations/api';
import { BookingStatusBadge } from '@/features/consultations/StatusBadge';
import { PaymentStatusBadge } from '@/features/payments/PaymentStatusBadge';
import { formatTimeIst } from '@/features/consultations/time';
import { currentLocale } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, formatLocalDate, formatPhone } from '@/lib/format';

/** Booking detail in a side drawer: user, question, birth details, Meet link, notes and actions. */
export function BookingDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  const booking = useBooking(id);

  return (
    <Sheet
      open={id !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>
            {booking.data
              ? t('consultations.drawer.title', { number: booking.data.booking.bookingNumber })
              : t('consultations.drawer.loading')}
          </SheetTitle>
          <SheetDescription>{t('consultations.drawer.description')}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          {booking.isPending ? (
            <LoadingBlock rows={6} />
          ) : booking.isError ? (
            <ErrorState error={booking.error} onRetry={() => void booking.refetch()} />
          ) : (
            <BookingDetailView key={booking.data.booking.id} detail={booking.data} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-2 py-1 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function BookingDetailView({ detail }: { detail: BookingDetail }) {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const b = detail.booking;
  const actions = useBookingActions(b.id);
  const [meetLink, setMeetLink] = useState(detail.meetLink ?? '');
  const [notes, setNotes] = useState(detail.adminNotes ?? '');
  const [cancelReason, setCancelReason] = useState('');
  const [now] = useState(() => Date.now());
  const open = isOpen(b.status);
  const started = Date.parse(b.startAt) <= now;
  const meetInvalid = meetLink.trim() !== '' && !MEET_LINK_PATTERN.test(meetLink.trim());
  const typeName = i18n.language === 'hi' ? b.typeNameHi : b.typeNameEn;
  const busy = Object.values(actions).some((a) => a.isPending);

  const run = <T,>(
    mutation: {
      mutate: (value: T, options: { onSuccess: () => void; onError: (e: unknown) => void }) => void;
    },
    value: T,
    success: string,
  ) => {
    mutation.mutate(value, {
      onSuccess: () => toast.success(success),
      onError: (error) => toast.error(errorMessage(t, error)),
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <dl>
        <Row label={t('consultations.columns.status')}>
          <BookingStatusBadge status={b.status} />
        </Row>
        <Row label={t('consultations.columns.when')}>
          {formatDateTime(b.startAt)} – {formatTimeIst(b.endAt)}
        </Row>
        <Row label={t('consultations.columns.type')}>
          {typeName} · {t(`consultations.mode.${b.mode}`)} ·{' '}
          {formatRupees(b.pricePaise, currentLocale())}
        </Row>
        <Row label={t('consultations.drawer.payment')}>
          {detail.payment ? (
            <span className="inline-flex flex-wrap items-center gap-2">
              <PaymentStatusBadge status={detail.payment.status} />
              {detail.payment.refundPending && (
                <span className="text-muted-foreground">
                  {t('consultations.drawer.refundPending')}
                </span>
              )}
              <Link
                to={`/payments?payment=${detail.payment.id}`}
                className="text-muted-foreground hover:underline"
              >
                {t('consultations.drawer.openPayment')}
              </Link>
            </span>
          ) : (
            <span className="text-muted-foreground">{t('consultations.drawer.notPaid')}</span>
          )}
        </Row>
        <Row label={t('consultations.columns.user')}>
          <Link to={`/users/${b.userId}`} className="font-medium hover:underline">
            {b.userName ?? t('users.noName')}
          </Link>
          <div className="text-muted-foreground tabular-nums">{formatPhone(b.userPhone)}</div>
          {detail.userEmail && <div className="text-muted-foreground">{detail.userEmail}</div>}
        </Row>
        {detail.holdExpiresAt && b.status === 'pendingPayment' && (
          <Row label={t('consultations.drawer.holdUntil')}>
            {formatTimeIst(detail.holdExpiresAt)}
          </Row>
        )}
        {detail.rescheduleCount > 0 && (
          <Row label={t('consultations.drawer.rescheduled')}>
            {t('consultations.drawer.times', { count: detail.rescheduleCount })}
          </Row>
        )}
        {detail.cancelledAt && (
          <Row label={t('consultations.drawer.cancelled')}>
            {formatDateTime(detail.cancelledAt)}
            {detail.cancelledBy &&
              ` · ${t(`consultations.cancelledBy.${detail.cancelledBy as 'user' | 'admin' | 'system'}`)}`}
            {detail.cancelReason && (
              <div className="text-muted-foreground">{detail.cancelReason}</div>
            )}
          </Row>
        )}
        <Row label={t('consultations.drawer.booked')}>{formatDateTime(detail.createdAt)}</Row>
      </dl>

      <Separator />
      <section>
        <h3 className="mb-1 text-sm font-medium">{t('consultations.drawer.question')}</h3>
        <p className="text-sm whitespace-pre-wrap text-muted-foreground">
          {detail.question ?? t('consultations.drawer.noQuestion')}
        </p>
      </section>

      <section>
        <h3 className="mb-1 text-sm font-medium">{t('consultations.drawer.birthDetails')}</h3>
        {detail.birthProfile ? (
          <dl>
            <Row label={t('consultations.drawer.name')}>
              {detail.birthProfile.name}
              {detail.birthProfile.label.trim() && ` (${detail.birthProfile.label.trim()})`}
            </Row>
            <Row label={t('consultations.drawer.birth')}>
              {formatLocalDate(detail.birthProfile.birthDate)}
              {detail.birthProfile.birthTime
                ? `, ${detail.birthProfile.birthTime.slice(0, 5)}`
                : `, ${t('consultations.drawer.timeUnknown')}`}
              <div className="text-muted-foreground">{detail.birthProfile.placeName}</div>
            </Row>
            {detail.birthProfile.kundli ? (
              <Row label={t('consultations.drawer.kundli')}>
                {t('consultations.drawer.kundliSummary', {
                  lagna: t(
                    `astro.sign.${detail.birthProfile.kundli.lagnaSign}` as 'astro.sign.aries',
                  ),
                  moon: t(
                    `astro.sign.${detail.birthProfile.kundli.moonSign}` as 'astro.sign.aries',
                  ),
                  nakshatra: t(
                    `astro.nakshatra.${detail.birthProfile.kundli.moonNakshatra}` as 'astro.nakshatra.ashwini',
                  ),
                  pada: detail.birthProfile.kundli.moonPada,
                })}
                {detail.birthProfile.kundli.isManglik && ` · ${t('consultations.drawer.manglik')}`}
              </Row>
            ) : null}
            <Button asChild variant="outline" size="sm" className="mt-2">
              <Link
                to={`/users/${b.userId}/kundli/${detail.birthProfile.id}`}
                state={{ backTo: `${location.pathname}${location.search}` }}
              >
                {t('consultations.drawer.openKundli')}
              </Link>
            </Button>
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">{t('consultations.drawer.noProfile')}</p>
        )}
      </section>

      <Separator />
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (meetInvalid) return;
          run(actions.setMeetLink, meetLink.trim() || null, t('consultations.drawer.meetSaved'));
        }}
      >
        <Field
          id="meet-link"
          label={t('consultations.drawer.meetLink')}
          hint={
            b.status === 'pendingPayment'
              ? t('consultations.drawer.meetHintPending')
              : t('consultations.drawer.meetHint')
          }
          error={meetInvalid ? t('consultations.drawer.meetInvalid') : undefined}
        >
          <div className="flex gap-2">
            <Input
              id="meet-link"
              value={meetLink}
              placeholder="https://meet.google.com/abc-defg-hij"
              disabled={!open}
              aria-invalid={meetInvalid}
              onChange={(e) => {
                setMeetLink(e.target.value);
              }}
            />
            {detail.meetLink && (
              <Button
                asChild
                variant="outline"
                size="icon"
                aria-label={t('consultations.drawer.openMeet')}
              >
                <a href={detail.meetLink} target="_blank" rel="noreferrer">
                  <ExternalLink />
                </a>
              </Button>
            )}
          </div>
        </Field>
        <Button
          type="submit"
          size="sm"
          className="w-fit"
          disabled={!open || meetInvalid || meetLink.trim() === (detail.meetLink ?? '') || busy}
        >
          {actions.setMeetLink.isPending && <Loader2 className="animate-spin" />}
          {t('consultations.drawer.saveMeet')}
        </Button>
      </form>

      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(actions.setNotes, notes.trim() || null, t('consultations.drawer.notesSaved'));
        }}
      >
        <Field
          id="admin-notes"
          label={t('consultations.drawer.notes')}
          hint={t('consultations.drawer.notesHint')}
        >
          <Textarea
            id="admin-notes"
            rows={3}
            maxLength={2000}
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
            }}
          />
        </Field>
        <Button
          type="submit"
          size="sm"
          variant="outline"
          className="w-fit"
          disabled={notes.trim() === (detail.adminNotes ?? '') || busy}
        >
          {t('consultations.drawer.saveNotes')}
        </Button>
      </form>

      {open && (
        <>
          <Separator />
          <div className="flex flex-wrap gap-2">
            {b.status === 'confirmed' && (
              <>
                <ConfirmDialog
                  trigger={
                    <Button size="sm" disabled={!started || busy}>
                      {t('consultations.drawer.complete')}
                    </Button>
                  }
                  title={t('consultations.drawer.completeTitle')}
                  description={t('consultations.drawer.completeText')}
                  confirmLabel={t('consultations.drawer.complete')}
                  onConfirm={() => {
                    run(actions.complete, undefined, t('consultations.drawer.completed'));
                  }}
                />
                <ConfirmDialog
                  trigger={
                    <Button size="sm" variant="outline" disabled={!started || busy}>
                      {t('consultations.drawer.noShow')}
                    </Button>
                  }
                  title={t('consultations.drawer.noShowTitle')}
                  description={t('consultations.drawer.noShowText')}
                  confirmLabel={t('consultations.drawer.noShow')}
                  onConfirm={() => {
                    run(actions.noShow, undefined, t('consultations.drawer.markedNoShow'));
                  }}
                />
              </>
            )}
            <ConfirmDialog
              trigger={
                <Button size="sm" variant="destructive" disabled={busy}>
                  {t('consultations.drawer.cancel')}
                </Button>
              }
              title={t('consultations.drawer.cancelTitle')}
              description={
                <span className="flex flex-col gap-2">
                  <span>{t('consultations.drawer.cancelText')}</span>
                  <Textarea
                    aria-label={t('consultations.drawer.cancelReason')}
                    placeholder={t('consultations.drawer.cancelReason')}
                    maxLength={500}
                    value={cancelReason}
                    onChange={(e) => {
                      setCancelReason(e.target.value);
                    }}
                  />
                </span>
              }
              confirmLabel={t('consultations.drawer.cancel')}
              destructive
              onConfirm={() => {
                if (cancelReason.trim().length < 3) {
                  toast.error(t('consultations.drawer.reasonRequired'));
                  return;
                }
                run(actions.cancel, cancelReason.trim(), t('consultations.drawer.cancelledToast'));
              }}
            />
          </div>
          {b.status === 'confirmed' && !started && (
            <p className="text-xs text-muted-foreground">
              {t('consultations.drawer.closeAfterStart')}
            </p>
          )}
        </>
      )}
    </div>
  );
}
