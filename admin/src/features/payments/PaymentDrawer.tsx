import { Loader2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Field } from '@/components/common/Field';
import { ErrorState, LoadingBlock } from '@/components/common/states';
import { Button } from '@/components/ui/button';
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
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { useAdmin } from '@/features/auth/authContext';
import { formatRupees } from '@/features/consultations/api';
import { usePayment, useRefund, type PaymentDetail } from '@/features/payments/api';
import { PaymentStatusBadge, RefundStatusBadge } from '@/features/payments/PaymentStatusBadge';
import { currentLocale } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, formatPhone } from '@/lib/format';

/** Payment detail in a side drawer: Razorpay ids, refunds, and the owner's refund action. */
export function PaymentDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  const payment = usePayment(id);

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
            {payment.data
              ? (payment.data.payment.invoiceNumber ?? t('payments.drawer.title'))
              : t('payments.drawer.loading')}
          </SheetTitle>
          <SheetDescription>{t('payments.drawer.description')}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          {payment.isPending ? (
            <LoadingBlock rows={6} />
          ) : payment.isError ? (
            <ErrorState error={payment.error} onRetry={() => void payment.refetch()} />
          ) : (
            <PaymentDetailView detail={payment.data} />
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

function PaymentDetailView({ detail }: { detail: PaymentDetail }) {
  const { t } = useTranslation();
  const admin = useAdmin();
  const p = detail.payment;
  const locale = currentLocale();

  return (
    <div className="flex flex-col gap-4">
      <dl>
        <Row label={t('payments.columns.status')}>
          <PaymentStatusBadge status={p.status} />
        </Row>
        <Row label={t('payments.columns.amount')}>
          {formatRupees(p.amountPaise, locale)}
          {p.refundedPaise > 0 && (
            <span className="text-muted-foreground">
              {' '}
              · {t('payments.refunded', { amount: formatRupees(p.refundedPaise, locale) })}
            </span>
          )}
        </Row>
        <Row label={t('payments.columns.for')}>
          {t(`payments.purpose.${p.purposeType}`)}
          {p.purposeReference && (
            <>
              {' · '}
              {p.purposeType === 'consultation' ? (
                <Link
                  to={`/consultations?tab=bookings&booking=${p.purposeId}`}
                  className="font-mono hover:underline"
                >
                  {p.purposeReference}
                </Link>
              ) : (
                <span className="font-mono">{p.purposeReference}</span>
              )}
            </>
          )}
          <div className="text-muted-foreground">{p.description}</div>
        </Row>
        <Row label={t('payments.columns.user')}>
          <Link to={`/users/${p.userId}`} className="font-medium hover:underline">
            {p.userName ?? t('users.noName')}
          </Link>
          <div className="text-muted-foreground tabular-nums">{formatPhone(p.userPhone)}</div>
        </Row>
        <Row label={t('payments.columns.method')}>
          {p.method ? t(`payments.method.${p.method}`, { defaultValue: p.method }) : '—'}
        </Row>
        <Row label={t('payments.drawer.started')}>{formatDateTime(p.createdAt)}</Row>
        <Row label={t('payments.drawer.paid')}>{formatDateTime(p.capturedAt)}</Row>
        {detail.failureReason && (
          <Row label={t('payments.drawer.failure')}>
            <span className="text-destructive">{detail.failureReason}</span>
          </Row>
        )}
        <Row label={t('payments.drawer.orderId')}>
          <code className="text-xs">{p.razorpayOrderId}</code>
        </Row>
        <Row label={t('payments.drawer.paymentId')}>
          {p.razorpayPaymentId ? <code className="text-xs">{p.razorpayPaymentId}</code> : '—'}
        </Row>
        <Row label={t('payments.columns.receipt')}>{p.invoiceNumber ?? '—'}</Row>
      </dl>

      <Separator />
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-medium">{t('payments.drawer.refunds')}</h3>
          {admin.role === 'owner' && detail.refundablePaise > 0 && (
            <RefundDialog paymentId={p.id} refundablePaise={detail.refundablePaise} />
          )}
        </div>
        {detail.refunds.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('payments.drawer.noRefunds')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {detail.refunds.map((r) => (
              <li key={r.id} className="rounded-lg border p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium tabular-nums">
                    {formatRupees(r.amountPaise, locale)}
                  </span>
                  <RefundStatusBadge status={r.status} />
                </div>
                <p className="mt-1 text-muted-foreground">{r.reason}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatDateTime(r.createdAt)} · {r.initiatedBy ?? t('payments.drawer.automatic')}
                  {r.razorpayRefundId && (
                    <>
                      {' · '}
                      <code>{r.razorpayRefundId}</code>
                    </>
                  )}
                </p>
                {r.error && <p className="mt-1 text-xs text-destructive">{r.error}</p>}
              </li>
            ))}
          </ul>
        )}
        {admin.role !== 'owner' && detail.refundablePaise > 0 && (
          <p className="text-xs text-muted-foreground">{t('payments.drawer.ownerOnly')}</p>
        )}
      </section>
    </div>
  );
}

/** Owner refund: full by default, or a part in rupees, with a reason. */
function RefundDialog({
  paymentId,
  refundablePaise,
}: {
  paymentId: string;
  refundablePaise: number;
}) {
  const { t } = useTranslation();
  const refund = useRefund(paymentId);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(refundablePaise / 100));
  const [reason, setReason] = useState('');
  const paise = Math.round(Number(amount) * 100);
  const amountInvalid = !Number.isFinite(paise) || paise < 100 || paise > refundablePaise;
  const reasonInvalid = reason.trim().length === 0 || reason.length > 500;
  const locale = currentLocale();

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setAmount(String(refundablePaise / 100));
          setReason('');
        }
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Undo2 />
          {t('payments.refund.action')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (amountInvalid || reasonInvalid) return;
            refund.mutate(
              { amountPaise: paise === refundablePaise ? null : paise, reason: reason.trim() },
              {
                onSuccess: () => {
                  toast.success(t('payments.refund.done'));
                  setOpen(false);
                },
                onError: (error) => toast.error(errorMessage(t, error)),
              },
            );
          }}
        >
          <DialogHeader>
            <DialogTitle>{t('payments.refund.title')}</DialogTitle>
            <DialogDescription>
              {t('payments.refund.description', {
                amount: formatRupees(refundablePaise, locale),
              })}
            </DialogDescription>
          </DialogHeader>
          <Field
            id="refund-amount"
            label={t('payments.refund.amount')}
            hint={t('payments.refund.amountHint', {
              max: formatRupees(refundablePaise, locale),
            })}
            error={
              amount !== '' && amountInvalid
                ? t('payments.refund.amountInvalid', {
                    max: formatRupees(refundablePaise, locale),
                  })
                : undefined
            }
          >
            <Input
              id="refund-amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min={1}
              max={refundablePaise / 100}
              value={amount}
              aria-invalid={amountInvalid}
              onChange={(e) => {
                setAmount(e.target.value);
              }}
            />
          </Field>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="refund-reason">{t('payments.refund.reason')}</Label>
            <Textarea
              id="refund-reason"
              value={reason}
              maxLength={500}
              rows={3}
              placeholder={t('payments.refund.reasonPlaceholder')}
              onChange={(e) => {
                setReason(e.target.value);
              }}
            />
          </div>
          <p className="text-xs text-muted-foreground">{t('payments.refund.note')}</p>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setOpen(false);
              }}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={amountInvalid || reasonInvalid || refund.isPending}
            >
              {refund.isPending && <Loader2 className="animate-spin" />}
              {t('payments.refund.confirm', {
                amount: Number.isFinite(paise) ? formatRupees(paise, locale) : '—',
              })}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
