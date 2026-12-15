import { Ban, CalendarCheck, CheckCircle2, Loader2, Printer } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Field } from '@/components/common/Field';
import { ErrorState, LoadingBlock } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { formatRupees } from '@/features/consultations/api';
import { PaymentStatusBadge } from '@/features/payments/PaymentStatusBadge';
import { PoojaStatusBadge } from '@/features/pooja/PoojaStatusBadge';
import {
  fetchCertificateHtml,
  useBooking,
  useBookingNotes,
  useCancelBooking,
  useCompleteBooking,
  useScheduleBooking,
  type AdminBooking,
} from '@/features/pooja/api';
import { currentLocale } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, formatLocalDate, formatLocalDateLong, formatPhone } from '@/lib/format';

/** Booking detail: participants, payments, set the muhurat date, complete, cancel, notes and the certificate. */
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
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>
            {booking.data?.booking.bookingNumber ?? t('pooja.detail.loading')}
          </SheetTitle>
          <SheetDescription>{t('pooja.detail.drawerText')}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          {booking.isPending ? (
            <LoadingBlock rows={6} />
          ) : booking.isError ? (
            <ErrorState error={booking.error} onRetry={() => void booking.refetch()} />
          ) : (
            <BookingDetail key={booking.data.booking.id} detail={booking.data} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-2 py-1 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

/** Prints the server-rendered certificate from a hidden frame. */
async function printCertificate(id: string) {
  const html = await fetchCertificateHtml(id);
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.position = 'fixed';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  frame.srcdoc = html;
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => {
      frame.remove();
    }, 60_000);
  };
  document.body.appendChild(frame);
}

function BookingDetail({ detail }: { detail: AdminBooking }) {
  const { t } = useTranslation();
  const locale = currentLocale();
  const b = detail.booking;
  const schedule = useScheduleBooking(b.id);
  const complete = useCompleteBooking(b.id);
  const cancel = useCancelBooking(b.id);
  const notes = useBookingNotes(b.id);
  const [date, setDate] = useState(b.poojaDate ?? '');
  const [muhurat, setMuhurat] = useState(b.muhuratText ?? '');
  const [notesText, setNotesText] = useState(detail.adminNotes ?? '');
  const [completing, setCompleting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [printing, setPrinting] = useState(false);

  const onError = (error: unknown) => toast.error(errorMessage(t, error));
  const dateValid = date !== '' && date >= detail.earliestDate;
  const scheduleChanged = date !== (b.poojaDate ?? '') || muhurat.trim() !== (b.muhuratText ?? '');

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <PoojaStatusBadge status={b.status} />
        {b.balancePaise > 0 && b.paidPaise > 0 && (
          <span className="text-sm text-amber-700 dark:text-amber-300">
            {t('pooja.bookings.due', { amount: formatRupees(b.balancePaise, locale) })}
          </span>
        )}
      </div>

      <dl>
        <Row label={t('pooja.bookings.user')}>
          {detail.userName ?? t('users.noName')}
          <div className="text-muted-foreground tabular-nums">{formatPhone(detail.userPhone)}</div>
        </Row>
        <Row label={t('pooja.bookings.pooja')}>
          {b.poojaNameEn}
          <div lang="hi" className="text-muted-foreground">
            {b.poojaNameHi}
          </div>
        </Row>
        <Row label={t('pooja.detail.place')}>
          {b.placeNameEn}
          <div lang="hi" className="text-muted-foreground">
            {b.placeNameHi}
          </div>
        </Row>
        <Row label={t('pooja.bookings.preferred')}>
          {b.preferredDate
            ? formatLocalDateLong(b.preferredDate)
            : t('pooja.bookings.noPreference')}
        </Row>
        <Row label={t('pooja.detail.poojaDate')}>
          {b.poojaDate ? (
            <>
              {formatLocalDateLong(b.poojaDate)}
              {b.muhuratText && <div className="text-muted-foreground">{b.muhuratText}</div>}
            </>
          ) : (
            t('pooja.detail.notSet')
          )}
        </Row>
        {b.sankalpText && <Row label={t('pooja.detail.sankalp')}>{b.sankalpText}</Row>}
        <Row label={t('pooja.detail.price')}>
          {formatRupees(b.pricePaise, locale)}
          <div className="text-muted-foreground">
            {b.payAdvance
              ? t('pooja.detail.advanceChosen', { amount: formatRupees(b.advancePaise, locale) })
              : t('pooja.detail.fullChosen')}
          </div>
        </Row>
        <Row label={t('pooja.bookings.paid')}>{formatRupees(b.paidPaise, locale)}</Row>
        <Row label={t('pooja.bookings.bookedAt')}>{formatDateTime(b.createdAt)}</Row>
        {b.cancelReason && <Row label={t('pooja.detail.cancelReason')}>{b.cancelReason}</Row>}
        {(b.status === 'cancelled' || b.status === 'refunded') && b.cancellationFeePaise > 0 && (
          <Row label={t('pooja.detail.feeKept')}>
            {formatRupees(b.cancellationFeePaise, locale)}
          </Row>
        )}
        {detail.completionOverrideReason && (
          <Row label={t('pooja.detail.overrideReason')}>{detail.completionOverrideReason}</Row>
        )}
      </dl>

      <Separator />
      <section aria-labelledby="pooja-participants">
        <h3 id="pooja-participants" className="mb-2 text-sm font-medium">
          {t('pooja.detail.participants', { count: b.participants.length })}
        </h3>
        <ol className="flex flex-col gap-2">
          {b.participants.map((p, index) => (
            <li key={index} className="rounded-md border p-3 text-sm">
              <div className="font-medium">{p.name}</div>
              <div className="text-muted-foreground">
                {t('pooja.detail.birth', {
                  date: formatLocalDate(p.dateOfBirth),
                  time: p.birthTime,
                  place: p.birthPlace,
                })}
              </div>
              <div className="text-muted-foreground">
                {t('pooja.detail.lineage', {
                  father: p.fatherName,
                  grandfather: p.grandfatherName,
                  gotra: p.gotra,
                })}
              </div>
            </li>
          ))}
        </ol>
      </section>

      {b.payments.length > 0 && (
        <>
          <Separator />
          <section aria-labelledby="pooja-payments">
            <h3 id="pooja-payments" className="mb-2 text-sm font-medium">
              {t('pooja.detail.payments')}
            </h3>
            <ul className="flex flex-col gap-1 text-sm">
              {b.payments.map((p) => (
                <li key={p.paymentId} className="flex flex-wrap items-center gap-2">
                  <span className="tabular-nums">{formatRupees(p.amountPaise, locale)}</span>
                  <PaymentStatusBadge status={p.status} />
                  {p.refundedPaise > 0 && (
                    <span className="text-muted-foreground">
                      {t('payments.refunded', { amount: formatRupees(p.refundedPaise, locale) })}
                    </span>
                  )}
                  <span className="ml-auto text-muted-foreground tabular-nums">
                    {formatDateTime(p.paidAt)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {detail.canSchedule && (
        <>
          <Separator />
          <section aria-labelledby="pooja-schedule" className="flex flex-col gap-3">
            <h3 id="pooja-schedule" className="text-sm font-medium">
              {b.poojaDate ? t('pooja.detail.changeDate') : t('pooja.detail.setDate')}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                id="pooja-date"
                label={t('pooja.detail.poojaDate')}
                hint={t('pooja.detail.earliest', {
                  date: formatLocalDateLong(detail.earliestDate),
                })}
              >
                <Input
                  id="pooja-date"
                  type="date"
                  min={detail.earliestDate}
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                  }}
                />
              </Field>
              <Field
                id="pooja-muhurat"
                label={t('pooja.detail.muhurat')}
                hint={t('pooja.detail.muhuratHint')}
              >
                <Input
                  id="pooja-muhurat"
                  value={muhurat}
                  maxLength={100}
                  placeholder="6:15–7:30 am"
                  onChange={(e) => {
                    setMuhurat(e.target.value);
                  }}
                />
              </Field>
            </div>
            <div>
              <Button
                disabled={!dateValid || !scheduleChanged || schedule.isPending}
                onClick={() => {
                  schedule.mutate(
                    { poojaDate: date, muhuratText: muhurat.trim() || null },
                    { onSuccess: () => toast.success(t('pooja.detail.scheduled')), onError },
                  );
                }}
              >
                {schedule.isPending ? <Loader2 className="animate-spin" /> : <CalendarCheck />}
                {t('pooja.detail.saveDate')}
              </Button>
            </div>
          </section>
        </>
      )}

      <Separator />
      <section aria-labelledby="pooja-notes" className="flex flex-col gap-2">
        <Field id="pooja-notes" label={t('pooja.detail.notes')} hint={t('pooja.detail.notesHint')}>
          <Textarea
            id="pooja-notes"
            value={notesText}
            maxLength={2000}
            onChange={(e) => {
              setNotesText(e.target.value);
            }}
          />
        </Field>
        <div>
          <Button
            variant="outline"
            size="sm"
            disabled={notesText.trim() === (detail.adminNotes ?? '') || notes.isPending}
            onClick={() => {
              notes.mutate(
                { adminNotes: notesText.trim() || null },
                { onSuccess: () => toast.success(t('pooja.saved')), onError },
              );
            }}
          >
            {notes.isPending && <Loader2 className="animate-spin" />}
            {t('pooja.detail.saveNotes')}
          </Button>
        </div>
      </section>

      <Separator />
      <div className="flex flex-wrap gap-2">
        {detail.canComplete && (
          <Button
            onClick={() => {
              setCompleting(true);
            }}
          >
            <CheckCircle2 />
            {t('pooja.detail.complete')}
          </Button>
        )}
        {b.certificateAvailable && (
          <Button
            variant="outline"
            disabled={printing}
            onClick={() => {
              setPrinting(true);
              printCertificate(b.id)
                .catch(onError)
                .finally(() => {
                  setPrinting(false);
                });
            }}
          >
            {printing ? <Loader2 className="animate-spin" /> : <Printer />}
            {t('pooja.detail.printCertificate')}
          </Button>
        )}
        {detail.canCancel && (
          <Button
            variant="ghost"
            className="text-destructive"
            onClick={() => {
              setCancelling(true);
            }}
          >
            <Ban />
            {t('pooja.detail.cancel')}
          </Button>
        )}
      </div>

      <CompleteDialog
        open={completing}
        needsOverride={detail.completeNeedsOverride}
        balance={formatRupees(b.balancePaise, locale)}
        pending={complete.isPending}
        onClose={() => {
          setCompleting(false);
        }}
        onSubmit={(overrideReason) => {
          complete.mutate(
            { overrideReason },
            {
              onSuccess: () => {
                setCompleting(false);
                toast.success(t('pooja.detail.completed'));
              },
              onError,
            },
          );
        }}
      />
      <CancelDialog
        open={cancelling}
        paid={b.paidPaise > 0}
        paidText={formatRupees(b.paidPaise, locale)}
        feeText={formatRupees(Math.round((b.paidPaise * b.cancellationFeePercent) / 100), locale)}
        feePercent={b.cancellationFeePercent}
        pending={cancel.isPending}
        onClose={() => {
          setCancelling(false);
        }}
        onSubmit={(reason, deductFee) => {
          cancel.mutate(
            { reason, deductFee },
            {
              onSuccess: () => {
                setCancelling(false);
                toast.success(t('pooja.detail.cancelled'));
              },
              onError,
            },
          );
        }}
      />
    </div>
  );
}

function CompleteDialog({
  open,
  needsOverride,
  balance,
  pending,
  onClose,
  onSubmit,
}: {
  open: boolean;
  needsOverride: boolean;
  balance: string;
  pending: boolean;
  onClose: () => void;
  onSubmit: (overrideReason: string | null) => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('pooja.detail.completeTitle')}</DialogTitle>
          <DialogDescription>
            {needsOverride
              ? t('pooja.detail.completeBalanceText', { amount: balance })
              : t('pooja.detail.completeText')}
          </DialogDescription>
        </DialogHeader>
        {needsOverride && (
          <Field
            id="complete-reason"
            label={t('pooja.detail.overrideReason')}
            hint={t('pooja.detail.overrideHint')}
          >
            <Textarea
              id="complete-reason"
              value={reason}
              maxLength={500}
              onChange={(e) => {
                setReason(e.target.value);
              }}
            />
          </Field>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            disabled={(needsOverride && reason.trim().length === 0) || pending}
            onClick={() => {
              onSubmit(needsOverride ? reason.trim() : null);
            }}
          >
            {pending && <Loader2 className="animate-spin" />}
            {t('pooja.detail.complete')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CancelDialog({
  open,
  paid,
  paidText,
  feeText,
  feePercent,
  pending,
  onClose,
  onSubmit,
}: {
  open: boolean;
  paid: boolean;
  paidText: string;
  feeText: string;
  feePercent: number;
  pending: boolean;
  onClose: () => void;
  onSubmit: (reason: string, deductFee: boolean) => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const [deductFee, setDeductFee] = useState(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('pooja.detail.cancelTitle')}</DialogTitle>
          <DialogDescription>
            {paid
              ? t('pooja.detail.cancelPaidText', { amount: paidText })
              : t('pooja.detail.cancelUnpaidText')}
          </DialogDescription>
        </DialogHeader>
        <Field
          id="cancel-reason"
          label={t('pooja.detail.cancelReason')}
          hint={t('pooja.detail.cancelReasonHint')}
        >
          <Textarea
            id="cancel-reason"
            value={reason}
            maxLength={500}
            onChange={(e) => {
              setReason(e.target.value);
            }}
          />
        </Field>
        {paid && feePercent > 0 && (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={deductFee}
              onCheckedChange={(checked) => {
                setDeductFee(checked === true);
              }}
            />
            {t('pooja.detail.deductFee', { percent: feePercent, amount: feeText })}
          </label>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('pooja.detail.back')}
          </Button>
          <Button
            variant="destructive"
            disabled={reason.trim().length === 0 || pending}
            onClick={() => {
              onSubmit(reason.trim(), deductFee);
            }}
          >
            {pending && <Loader2 className="animate-spin" />}
            {t('pooja.detail.cancel')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
