import { Ban, Loader2, PackageCheck, Printer, Truck } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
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
import { OrderStatusBadge } from '@/features/shop/OrderStatusBadge';
import {
  useCancelOrder,
  useChangeOrderStatus,
  useOrder,
  type AdminOrder,
  type AddressSnapshot,
} from '@/features/shop/api';
import { currentLocale } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, formatPhone } from '@/lib/format';

/** Order detail: items, address, timeline, next status, cancel + refund, and a printable packing slip. */
export function OrderDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  const order = useOrder(id);

  return (
    <Sheet
      open={id !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg print:hidden">
        <SheetHeader>
          <SheetTitle>{order.data?.order.orderNumber ?? t('shop.orders.loading')}</SheetTitle>
          <SheetDescription>{t('shop.orders.drawerText')}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          {order.isPending ? (
            <LoadingBlock rows={6} />
          ) : order.isError ? (
            <ErrorState error={order.error} onRetry={() => void order.refetch()} />
          ) : (
            <OrderDetail detail={order.data} />
          )}
        </div>
      </SheetContent>
      {order.data && createPortal(<PackingSlip detail={order.data} />, document.body)}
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

function AddressLines({ address }: { address: AddressSnapshot }) {
  return (
    <>
      <div>{address.name}</div>
      <div>{address.line1}</div>
      {address.line2 && <div>{address.line2}</div>}
      {address.landmark && <div>{address.landmark}</div>}
      <div>
        {address.city}, {address.state} {address.pincode}
      </div>
      <div className="tabular-nums">{formatPhone(address.phone)}</div>
    </>
  );
}

function OrderDetail({ detail }: { detail: AdminOrder }) {
  const { t, i18n } = useTranslation();
  const locale = currentLocale();
  const { order } = detail;
  const change = useChangeOrderStatus(order.id);
  const cancel = useCancelOrder(order.id);
  const [shipping, setShipping] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const canCancel =
    order.status === 'pendingPayment' || order.status === 'paid' || order.status === 'packed';

  const onError = (error: unknown) => toast.error(errorMessage(t, error));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <OrderStatusBadge status={order.status} />
        {order.payment && <PaymentStatusBadge status={order.payment.status} />}
      </div>

      <dl>
        <Row label={t('shop.orders.buyer')}>
          {detail.userName ?? t('users.noName')}
          <div className="text-muted-foreground tabular-nums">{formatPhone(detail.userPhone)}</div>
        </Row>
        <Row label={t('shop.orders.address')}>
          {order.address ? <AddressLines address={order.address} /> : '—'}
        </Row>
        {order.notes && <Row label={t('shop.orders.notes')}>{order.notes}</Row>}
        {order.invoiceNumber && (
          <Row label={t('shop.orders.invoice')}>
            <span className="font-mono text-xs">{order.invoiceNumber}</span>
          </Row>
        )}
        {order.trackingNumber && (
          <Row label={t('shop.orders.tracking')}>
            {order.courier} · <span className="font-mono">{order.trackingNumber}</span>
          </Row>
        )}
        {order.cancelReason && (
          <Row label={t('shop.orders.cancelReason')}>{order.cancelReason}</Row>
        )}
      </dl>

      <Separator />
      <ul className="flex flex-col gap-2 text-sm">
        {order.items.map((item) => (
          <li key={item.productId} className="flex justify-between gap-3">
            <span>
              {i18n.language === 'hi' ? item.nameHi : item.nameEn} × {item.quantity}
              <span className="block font-mono text-xs text-muted-foreground">{item.sku}</span>
            </span>
            <span className="tabular-nums">{formatRupees(item.lineTotalPaise, locale)}</span>
          </li>
        ))}
      </ul>
      <dl className="text-sm">
        <Row label={t('shop.orders.subtotal')}>{formatRupees(order.subtotalPaise, locale)}</Row>
        <Row label={t('shop.orders.shipping')}>{formatRupees(order.shippingPaise, locale)}</Row>
        <Row label={t('shop.orders.gstIncluded')}>{formatRupees(order.taxPaise, locale)}</Row>
        <Row label={t('shop.orders.total')}>
          <strong>{formatRupees(order.totalPaise, locale)}</strong>
        </Row>
      </dl>

      <Separator />
      <ol className="flex flex-col gap-1 text-sm">
        {order.timeline.map((step) => (
          <li key={step.status} className="flex justify-between">
            <span>{t(`shop.status.${step.status}`)}</span>
            <span className="text-muted-foreground tabular-nums">{formatDateTime(step.at)}</span>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap gap-2">
        {detail.nextStatuses.includes('packed') && (
          <Button
            disabled={change.isPending}
            onClick={() => {
              change.mutate(
                { status: 'packed' },
                { onSuccess: () => toast.success(t('shop.saved')), onError },
              );
            }}
          >
            <PackageCheck /> {t('shop.orders.markPacked')}
          </Button>
        )}
        {detail.nextStatuses.includes('shipped') && (
          <Button
            variant={detail.nextStatuses.includes('packed') ? 'outline' : 'default'}
            onClick={() => {
              setShipping(true);
            }}
          >
            <Truck /> {t('shop.orders.markShipped')}
          </Button>
        )}
        {detail.nextStatuses.includes('delivered') && (
          <Button
            disabled={change.isPending}
            onClick={() => {
              change.mutate(
                { status: 'delivered' },
                { onSuccess: () => toast.success(t('shop.saved')), onError },
              );
            }}
          >
            <PackageCheck /> {t('shop.orders.markDelivered')}
          </Button>
        )}
        {order.address && (
          <Button
            variant="outline"
            onClick={() => {
              window.print();
            }}
          >
            <Printer /> {t('shop.orders.printSlip')}
          </Button>
        )}
        {canCancel && (
          <Button
            variant="destructive"
            onClick={() => {
              setCancelling(true);
            }}
          >
            <Ban /> {t('shop.orders.cancel')}
          </Button>
        )}
      </div>

      <ShipDialog
        open={shipping}
        pending={change.isPending}
        onClose={() => {
          setShipping(false);
        }}
        onSubmit={(courier, trackingNumber) => {
          change.mutate(
            { status: 'shipped', courier, trackingNumber },
            {
              onSuccess: () => {
                toast.success(t('shop.saved'));
                setShipping(false);
              },
              onError,
            },
          );
        }}
      />
      <CancelDialog
        open={cancelling}
        paid={order.status !== 'pendingPayment'}
        pending={cancel.isPending}
        onClose={() => {
          setCancelling(false);
        }}
        onSubmit={(reason) => {
          cancel.mutate(reason, {
            onSuccess: () => {
              toast.success(t('shop.orders.cancelled'));
              setCancelling(false);
            },
            onError,
          });
        }}
      />
    </div>
  );
}

function ShipDialog({
  open,
  pending,
  onClose,
  onSubmit,
}: {
  open: boolean;
  pending: boolean;
  onClose: () => void;
  onSubmit: (courier: string, trackingNumber: string) => void;
}) {
  const { t } = useTranslation();
  const [courier, setCourier] = useState('');
  const [tracking, setTracking] = useState('');
  const valid = courier.trim().length > 0 && tracking.trim().length > 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('shop.orders.markShipped')}</DialogTitle>
          <DialogDescription>{t('shop.orders.shipText')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Field id="ship-courier" label={t('shop.orders.courier')}>
            <Input
              id="ship-courier"
              value={courier}
              maxLength={60}
              placeholder="India Post"
              onChange={(e) => {
                setCourier(e.target.value);
              }}
            />
          </Field>
          <Field id="ship-tracking" label={t('shop.orders.trackingNumber')}>
            <Input
              id="ship-tracking"
              value={tracking}
              maxLength={60}
              onChange={(e) => {
                setTracking(e.target.value);
              }}
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            disabled={!valid || pending}
            onClick={() => {
              onSubmit(courier.trim(), tracking.trim());
            }}
          >
            {pending && <Loader2 className="animate-spin" />}
            {t('shop.orders.markShipped')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CancelDialog({
  open,
  paid,
  pending,
  onClose,
  onSubmit,
}: {
  open: boolean;
  paid: boolean;
  pending: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => void;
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
          <DialogTitle>{t('shop.orders.cancelTitle')}</DialogTitle>
          <DialogDescription>
            {paid ? t('shop.orders.cancelPaidText') : t('shop.orders.cancelUnpaidText')}
          </DialogDescription>
        </DialogHeader>
        <Field
          id="cancel-reason"
          label={t('shop.orders.cancelReason')}
          hint={t('shop.orders.cancelReasonHint')}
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
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('shop.orders.back')}
          </Button>
          <Button
            variant="destructive"
            disabled={reason.trim().length === 0 || pending}
            onClick={() => {
              onSubmit(reason.trim());
            }}
          >
            {pending && <Loader2 className="animate-spin" />}
            {t('shop.orders.cancel')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Shown only when printing: ship-to address and the items to pack. Prices are left off. */
function PackingSlip({ detail }: { detail: AdminOrder }) {
  const { t } = useTranslation();
  const { order } = detail;
  return (
    <div className="packing-slip hidden p-8 text-black print:block">
      <h1 className="mb-1 text-xl font-semibold">{t('shop.slip.title')}</h1>
      <p className="mb-4 font-mono text-sm">
        {order.orderNumber}
        {order.invoiceNumber ? ` · ${order.invoiceNumber}` : ''}
      </p>
      <h2 className="font-semibold">{t('shop.slip.shipTo')}</h2>
      <div className="mb-4 text-lg leading-snug">
        {order.address && <AddressLines address={order.address} />}
      </div>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            <th className="border p-2 text-left">{t('shop.slip.item')}</th>
            <th className="border p-2 text-left">{t('shop.products.sku')}</th>
            <th className="border p-2 text-right">{t('shop.slip.qty')}</th>
            <th className="border p-2">{t('shop.slip.packed')}</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item) => (
            <tr key={item.productId}>
              <td className="border p-2">
                {item.nameEn}
                <div lang="hi">{item.nameHi}</div>
              </td>
              <td className="border p-2 font-mono">{item.sku}</td>
              <td className="border p-2 text-right">{item.quantity}</td>
              <td className="border p-2" />
            </tr>
          ))}
        </tbody>
      </table>
      {order.notes && (
        <p className="mt-4 text-sm">
          {t('shop.orders.notes')}: {order.notes}
        </p>
      )}
    </div>
  );
}
