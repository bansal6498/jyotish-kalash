# 1.7 — Payments: Razorpay, payment records, refunds

## Goal
One reusable payment system used by consultations now and by shop and pooja later. Payments are confirmed only by the server.

## Before coding
Read Razorpay's current docs: Orders API, Standard Checkout for React Native (`react-native-razorpay`), payment signature verification, webhooks (`payment.captured`, `payment.failed`, `order.paid`, `refund.processed`), Refunds API. Use **test mode** keys.

## Scope
1. **Entities**
   - `Payment` (Id, UserId, PurposeType `Consultation|ShopOrder|Pooja`, PurposeId, AmountPaise, Currency, RazorpayOrderId, RazorpayPaymentId?, Status `Created|Authorized|Captured|Failed|Refunded|PartiallyRefunded`, Method?, FailureReason?, CreatedAt, CapturedAt)
   - `Refund` (Id, PaymentId, AmountPaise, RazorpayRefundId, Status, Reason, InitiatedByAdminId, CreatedAt)
   - `WebhookEvent` (Id, Provider, EventId, EventType, PayloadJson, ReceivedAt, ProcessedAt, Error) — unique `EventId` for idempotency
   - `Invoice` numbering sequence (for receipts; GST details configurable in settings)
2. **Payment service** (Application)
   - `CreatePaymentAsync(purpose)` prices on the server from the purpose entity, creates a Razorpay order (amount in paise, receipt = our id, notes = purpose), returns order id + key id to the app.
   - `VerifyAsync(orderId, paymentId, signature)` — HMAC-SHA256 check with key secret; on success mark captured and call the purpose handler (`IPaymentPurposeHandler` per purpose type).
   - Webhook endpoint `POST /webhooks/razorpay` — verify `X-Razorpay-Signature` with webhook secret over the raw body; store event; process idempotently; return 200 quickly.
   - Reconciliation job: every 15 min, check `Created` payments older than 10 min against Razorpay and settle them.
   - Refunds: full or partial, from admin only, Owner role; record and audit.
3. **Consultation integration**
   - Booking hold → create payment → app opens checkout → verify → booking `Confirmed`.
   - Payment after hold expiry: refund automatically, or re-confirm if the slot is still free (configurable).
   - Cancellation refund rules from `BookingSettings` (full refund if cancelled before X hours, else none — confirm with owner).
4. **API**
   - `POST /payments` (purposeType, purposeId) → order details; `POST /payments/verify`; `GET /me/payments`.
   - Admin: payments list (filters: date, status, purpose), detail with Razorpay ids, refund action; daily totals.
5. **Mobile**
   - Reusable `usePayment` hook: create order → open Razorpay checkout (prefill phone, name, email) → verify → success / failure screens with retry.
   - Handles app being killed mid-payment: on next launch, pending payments are re-checked via the API.
   - Payment history in Profile.
6. **Admin**: Payments page, refund dialog with amount and reason, dashboard revenue cards now live.
7. **Tests**: signature verification (known test vectors), webhook idempotency (same event twice), purpose handler called once, refund rules, reconciliation.

## Acceptance criteria
- [ ] A consultation can be booked and paid with Razorpay test UPI/card; booking becomes `Confirmed`.
- [ ] Faking success in the app without a valid signature does not confirm anything.
- [ ] Replayed webhooks do not double-process.
- [ ] Owner can refund from admin; status updates after Razorpay's refund webhook.
- [ ] No Razorpay secret exists in the mobile app or admin bundle.

## Prompt
```
Read CLAUDE.md and docs/build/07-payments.md. Read the current Razorpay docs listed there first.
Implement sub-phase 1.7 on branch feature/1.7-payments with Razorpay test mode.
Confirm consultation refund rules with me before coding them.
Finish with the report from CLAUDE.md §7 and update PROGRESS.md.
```
