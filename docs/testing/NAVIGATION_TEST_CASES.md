# Navigation test cases (mobile)

Rule under test: **Back returns to the screen you came from**, even when that screen is in a different tab. A **footer tab tap** always opens that tab's first screen. Run each case on iOS and Android; repeat the Hardware Back cases on Android only. Header Back = the arrow button in the page header.

Legend: Home / Kundli / Consult / Shop are footer tabs. Profile and Matching are hidden tabs (no footer button).

## A. Footer tabs

| ID  | Steps                                                     | Expected                                                                      |
| --- | --------------------------------------------------------- | ----------------------------------------------------------------------------- |
| A1  | From Home tap Kundli, Consult, Shop, Home in turn         | Each opens its first screen; the active tab is highlighted                    |
| A2  | Home → Kundli → Saved kundlis → tap Home → tap Kundli     | Kundli opens its first screen, not Saved                                      |
| A3  | Profile → My Orders → tap Shop                            | Shop first screen, not My Orders                                              |
| A4  | Profile → My Poojas → tap Home                            | Home first screen, not pooja bookings                                         |
| A5  | Consult → My bookings → tap Shop → tap Consult            | Consult first screen                                                          |
| A6  | Shop → Cart → tap Home → tap Shop                         | Shop first screen, not Cart                                                   |
| A7  | On a tab's first screen, tap its own footer icon          | Nothing breaks; stays on the first screen                                     |
| A8  | On a deep screen (Shop → Product), tap Shop footer        | Pops to Shop first screen                                                     |
| A9  | Home → Profile → My Orders → Back → Profile → Home → Shop | Shop first screen (earlier bug)                                               |
| A10 | Open Matching from Kundli; check footer                   | Kundli is highlighted                                                         |
| A11 | Open Profile from the Home avatar; check footer           | Home is highlighted                                                           |
| A12 | Footer shape on all four tabs                             | Rounded top corners, gold circle on active tab, no tab-bar overlap on content |

## B. Home

| ID  | Steps                                                    | Expected                                                                    |
| --- | -------------------------------------------------------- | --------------------------------------------------------------------------- |
| B1  | Home → bell → Notifications → Back                       | Home                                                                        |
| B2  | Home → avatar → Profile → Back                           | Home (Profile has no back button: check how you return, see Open questions) |
| B3  | Home → Chogadia card → Back                              | Home                                                                        |
| B4  | Home → Full Panchang → Back                              | Home                                                                        |
| B5  | Home → Tools: Kundli → Back (no back button on tab root) | Kundli is a root: no back arrow                                             |
| B6  | Home → Tools: Matching → Back                            | **Home** (not Kundli)                                                       |
| B7  | Home → Tools: Horoscope → Back                           | Home                                                                        |
| B8  | Home → Tools: Panchang → Back                            | Home                                                                        |
| B9  | Home → Horoscope section sign tile → Back                | Home                                                                        |
| B10 | Home → Book Astrologer & Vastu → Back/footer        | Consult root; no back arrow                                                 |
| B11 | Home → Shop & Services card (Explore) → shop; category tile → footer Home     | Home                                                                        |
| B12 | Home → Shop & Services "See all" → footer Home           | Home                                                                        |
| B13 | Panchang: in-page round Back button                      | Home                                                                        |
| B14 | Choghadiya/Panchang from Home, Android hardware Back     | Home                                                                        |

## C. Kundli

| ID  | Steps                                                           | Expected                                                         |
| --- | --------------------------------------------------------------- | ---------------------------------------------------------------- |
| C1  | Kundli → Generate → Kundli report → Back                        | Kundli form                                                      |
| C2  | Kundli → Saved kundlis → Back                                   | Kundli form                                                      |
| C3  | Saved → open kundli → Back                                      | Saved                                                            |
| C4  | Saved → edit kundli → Save / Back                               | Saved                                                            |
| C5  | Kundli report → Consult CTA (Talk to astrologer) → Back         | Kundli report; hardware Back too                                 |
| C6  | Kundli report tab chips (Dasha, Transits…) switching, then Back | Leaves report in one Back (chips are not history)                |
| C7  | Kundli → Kundli Matching banner → Back                          | **Kundli**                                                       |
| C8  | Kundli → Matching → New match → Back                            | Matching list                                                    |
| C9  | New match → Submit                                              | Match report opens; Back returns to Matching list (not the form) |
| C10 | Match report → Edit → Back / Save                               | Match report                                                     |
| C11 | Match report → Delete → confirm                                 | Matching list                                                    |
| C12 | Matching list → open card → Back                                | Matching list                                                    |
| C13 | Matching list → card edit icon → Back                           | Matching list                                                    |
| C14 | Guest user: Matching                                            | Empty/guest state; Back returns to origin                        |

## D. Consult

| ID  | Steps                                                        | Expected                                           |
| --- | ------------------------------------------------------------ | -------------------------------------------------- |
| D1  | Consult → My bookings → Back                                 | Consult                                            |
| D2  | My bookings → booking → Back                                 | My bookings                                        |
| D3  | Consult → Book (type) → complete booking                     | Booking detail; Back goes to Consult, not the form |
| D4  | Booking detail → Reschedule → Save                           | Booking detail                                     |
| D5  | Booking detail → Reschedule → Back                           | Booking detail                                     |
| D6  | Booking detail → Payment → Back                              | Booking detail                                     |
| D7  | My bookings empty state action →                             | Consult                                            |
| D8  | Profile → Payments → payment (consult) → Booking link → Back | Payment detail                                     |

## E. Shop

| ID  | Steps                                                     | Expected                                             |
| --- | --------------------------------------------------------- | ---------------------------------------------------- |
| E1  | Shop → product → Back                                     | Shop                                                 |
| E2  | Product → Add to cart → Go to cart → Back                 | Product                                              |
| E3  | Shop header cart icon → Cart → Back                       | Shop                                                 |
| E4  | Cart → product → Back                                     | Cart                                                 |
| E5  | Cart → Checkout → Back                                    | Cart                                                 |
| E6  | Checkout → Address → Save / Back                          | Checkout                                             |
| E7  | Checkout → Place order                                    | Order detail; Back goes to Shop/Orders, not Checkout |
| E8  | Shop → My Orders → order → Back, Back                     | Orders → Shop                                        |
| E9  | Order detail → product → Back                             | Order detail                                         |
| E10 | Order detail → payment → Back                             | Order detail                                         |
| E11 | Empty cart/checkout/orders action                         | Shop                                                 |
| E12 | Home category tile → Shop (category filter) → Back/footer | Home on footer Home                                  |

## F. Pooja (Home stack)

| ID  | Steps                           | Expected                            |
| --- | ------------------------------- | ----------------------------------- |
| F1  | Pooja list → pooja → Back       | Pooja list                          |
| F2  | Pooja → Book → complete         | Booking detail; Back skips the form |
| F3  | Pooja list → My bookings → Back | Pooja list                          |
| F4  | Bookings → booking → Back       | Bookings                            |
| F5  | Booking → Payment → Back        | Booking                             |
| F6  | Booking → Help link → Back      | Booking                             |
| F7  | Bookings empty-state action     | Pooja list                          |

## G. Profile (hidden tab, opened from Home)

Each: open from Profile, press header Back, must land on **Profile** (not Home) when Profile was the origin.

| ID  | Steps                                                     | Expected            |
| --- | --------------------------------------------------------- | ------------------- |
| G1  | Profile → Edit profile → Back / Save                      | Profile             |
| G2  | Profile → Birth profiles → Back                           | Profile             |
| G3  | Birth profiles → New → Save / Back                        | Birth profiles list |
| G4  | Birth profiles → profile → Edit/Delete                    | List                |
| G5  | Profile → Addresses → Back                                | Profile             |
| G6  | Addresses → New / open one → Save / Delete / Back         | Addresses list      |
| G7  | Profile → Notifications → Back                            | Profile             |
| G8  | Profile → Payments → Back                                 | Profile             |
| G9  | Payments → payment → Back                                 | Payments            |
| G10 | Payment → linked Consult booking → Back                   | Payment             |
| G11 | Payment → linked Shop order → Back                        | Payment             |
| G12 | Payment → linked Pooja booking → Back                     | Payment             |
| G13 | Profile → My Orders → Back                                | **Profile**         |
| G14 | Profile → My Orders → order → Back, Back                  | Orders → Profile    |
| G15 | Profile → My Poojas → Back                                | **Profile**         |
| G16 | Profile → My Poojas → booking → Back, Back                | Bookings → Profile  |
| G17 | Profile → Settings → Back                                 | Profile             |
| G18 | Settings → Delete account → Back                          | Settings            |
| G19 | Delete account → pick Consult / Order / Pooja item → Back | Delete account      |
| G20 | Profile → Help → Back                                     | Profile             |
| G21 | Profile → About → Back                                    | Profile             |
| G22 | Pooja booking → Help → Back, then Back                    | Booking → Bookings  |

## H. Notifications and deep links

| ID  | Steps                                                                            | Expected                                                                   |
| --- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| H1  | Home → bell → tap each notification type (consult, order, pooja, payment) → Back | Notifications                                                              |
| H2  | Push notification tap with app closed                                            | Target screen opens; Back goes to that tab's first screen (not blank/exit) |
| H3  | Push notification tap with app in background                                     | Target opens; Back returns to the screen you were on                       |
| H4  | Old `/consultations/<id>` link                                                   | Redirects to consult detail                                                |
| H5  | Open Matching/Kundli deep link                                                   | Back goes to the tab's first screen                                        |

## I. Android hardware Back

| ID  | Steps                                      | Expected                                |
| --- | ------------------------------------------ | --------------------------------------- |
| I1  | Profile → My Orders → hardware Back        | Profile                                 |
| I2  | Home → Matching → hardware Back            | Home                                    |
| I3  | Kundli → Matching → hardware Back          | Kundli                                  |
| I4  | Any same-tab detail screen → hardware Back | Previous screen in that tab             |
| I5  | On a tab root                              | Default behaviour (exit / previous tab) |

## J. Edge cases

| ID  | Steps                                                                                           | Expected                                                                               |
| --- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| J1  | Rapid double-tap on Back                                                                        | One step only, no blank screen                                                         |
| J2  | Home → Profile → Orders → Back → Back (twice)                                                   | Profile → Home? (see Open questions)                                                   |
| J3  | Open Orders from Profile, then Shop footer, then Profile (via Home avatar), Orders again → Back | Profile                                                                                |
| J4  | Kill and reopen app mid-flow                                                                    | Opens Home; Back never shows a blank screen                                            |
| J5  | Guest mode: open Profile / Matching / Orders → Back                                             | Origin screen                                                                          |
| J6  | Language switch (EN/Hindi) then repeat A3, G13                                                  | Same behaviour                                                                         |
| J7  | Header Back visibility                                                                          | Visible on every non-root screen; hidden on Home, Kundli, Consult, Shop, Profile roots |

## Open questions to decide while testing

- Profile now has a back arrow (B2, J2): it returns to where Profile was opened (usually Home).
- The footer dock design is currently only in `git stash` (`stash@{0}`) and the working tree; commit it deliberately.
