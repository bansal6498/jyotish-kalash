# 1.6 — Consultations: availability, slots, bookings

## Goal
Users book an audio or video consultation in an available slot at a fixed price. The astrologer controls availability and adds the Google Meet link. Payment is plugged in during 1.7 — this sub-phase uses a "pending payment" state.

## Inputs (confirm before coding)
Session types (e.g. 15 / 30 / 60 min), audio vs video price, working hours per weekday, gap between sessions, how far ahead users can book, minimum notice, cancellation and reschedule rules.

## Scope
1. **Entities**
   - `ConsultationType` (AstrologerId, NameEn/Hi, DurationMinutes, Mode `Audio|Video`, PricePaise, IsActive, SortOrder)
   - `AvailabilityRule` (AstrologerId, DayOfWeek, StartTime, EndTime, IsActive) — multiple windows per day
   - `BlockedPeriod` (AstrologerId, StartAt, EndAt, Reason)
   - `BookingSettings` (AstrologerId, BufferMinutes, MinNoticeHours, MaxDaysAhead, HoldMinutes default 10, CancelBeforeHours, RescheduleBeforeHours, MaxReschedules)
   - `ConsultationBooking` (Id, BookingNumber, UserId, AstrologerId, ConsultationTypeId, BirthProfileId, StartAt, EndAt, Mode, PricePaise, Status, Question/notes from user, MeetLink, HoldExpiresAt, CancelledAt, CancelReason, CompletedAt, AdminNotes)
   - Status flow: `PendingPayment → Confirmed → Completed` / `Cancelled` / `NoShow` / `Expired` (hold lapsed).
2. **Slot engine** (Application, fully unit tested)
   - Generate slots for a date range from rules − blocked periods − existing bookings (including active holds) with buffer, min notice and max days ahead; IST display.
   - Concurrency-safe booking: a unique constraint / transaction prevents double booking of the same time.
   - Background job (hosted service) expires unpaid holds.
3. **API**
   - `GET /consultations/types`, `GET /consultations/slots?typeId=&from=&to=`
   - `POST /consultations/bookings` (typeId, start, birthProfileId, question) → creates hold `PendingPayment`
   - `GET /me/consultations` (upcoming/past), `GET /me/consultations/{id}`
   - `POST /me/consultations/{id}/cancel`, `POST /me/consultations/{id}/reschedule` (rules enforced server-side)
   - Admin: CRUD types, availability rules, blocked periods, booking settings; bookings list (calendar + table, filters); booking detail with user's Kundli link; set Meet link; mark completed / no-show; cancel with reason.
4. **Admin UI**
   - Weekly availability editor, blocked dates calendar, consultation types and prices.
   - Bookings calendar (day/week) and list; detail drawer with user info, question, Kundli summary, Meet link field.
5. **Mobile UI**
   - Consult tab: astrologer card (photo, bio, languages) → choose type (duration, audio/video, price) → pick date → pick slot → choose birth profile → question → review → (payment in 1.7).
   - My consultations: upcoming with countdown and "Join on Google Meet" button (visible when link is set and within 15 min of start), past, cancelled; cancel/reschedule within rules.
6. **Tests**: slot generation (DST-free IST, buffers, blocked days, min notice), double-booking race, hold expiry, cancel/reschedule rules.

## Acceptance criteria
- [ ] Changing availability in admin changes slots in the app immediately.
- [ ] Two users trying the same slot at once: only one gets it.
- [ ] Unpaid holds free the slot after the hold time.
- [ ] Meet link added in admin appears in the app; join button opens Google Meet.
- [ ] Cancel/reschedule blocked outside allowed windows with a clear message.

## Prompt
```
Read CLAUDE.md and docs/build/06-consultations.md.
First confirm the consultation inputs with me (types, prices, hours, rules). Then implement sub-phase 1.6
on branch feature/1.6-consultations: backend + tests first, then admin, then mobile.
Finish with the report from CLAUDE.md §7 and update PROGRESS.md.
```
