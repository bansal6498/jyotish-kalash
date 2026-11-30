# 1.10 — Pooja: booking, part payments, certificates

## Goal
Users book poojas performed by the astrologer's team, pay in full or in parts, rebook, and download a certificate after completion.

## Inputs (confirm before coding)
Pooja list with prices and descriptions, whether a date is chosen by the user or assigned, available days, advance/part-payment rules (e.g. 50% advance), what details are needed (names, gotra, sankalp), certificate format, cancellation/refund rules.

## Scope
1. **Entities**
   - `Pooja` (AstrologerId, NameEn/Hi, DescriptionEn/Hi, BenefitsEn/Hi, ImageUrl, PricePaise, AdvancePercent?, DurationText, AvailableDays/BlockedDates, MaxPerDay?, IsActive)
   - `PoojaBooking` (BookingNumber, UserId, PoojaId, PoojaDate, ParticipantsJson (name, gotra, relation), SankalpText, PriceSnapshotPaise, PaidPaise, Status, CertificateUrl, AdminNotes)
   - Status flow: `PendingPayment → AdvancePaid → FullyPaid → Scheduled → Completed`, or `Cancelled` / `Refunded`.
   - Payments linked through the 1.7 `Payment` table (purpose `Pooja`); one booking can have several payments.
2. **API**
   - `GET /poojas`, `GET /poojas/{id}`, `GET /poojas/{id}/dates`
   - `POST /pooja-bookings` → booking + first payment (advance or full)
   - `POST /me/pooja-bookings/{id}/pay-balance` → payment for the pending amount
   - `GET /me/pooja-bookings`, `GET /me/pooja-bookings/{id}`, `POST /me/pooja-bookings/{id}/rebook` (copies details to a new booking), `GET /me/pooja-bookings/{id}/certificate`
   - Admin: CRUD poojas; bookings by date; mark scheduled/completed; upload certificate (PDF/image to Blob, private with signed URLs); cancel + refund.
3. **Mobile**: pooja list and detail, date picker, participant details form, pay advance or full, booking detail with "Complete payment" for pending balance, certificate download/share, rebook button.
4. **Admin**: pooja catalogue editor (both languages), daily pooja schedule, booking detail with participants and payment history, certificate upload.
5. **Notifications**: booking confirmed, balance due reminder (e.g. 2 days before pooja date), pooja completed with certificate ready.
6. **Tests**: part-payment totals, cannot complete without full payment (unless admin overrides with audit), rebook copy, certificate access only by owner of the booking.

## Acceptance criteria
- [ ] Book with advance → pay balance later → status `FullyPaid`.
- [ ] Admin uploads a certificate → user is notified and can download it; other users cannot access it.
- [ ] Rebook creates a new booking with the same participant details.

## Prompt
```
Read CLAUDE.md and docs/build/10-pooja.md. Confirm the pooja inputs with me first.
Implement sub-phase 1.10 on branch feature/1.10-pooja, reusing the payment and notification services.
Finish with the report from CLAUDE.md §7 and update PROGRESS.md.
```
