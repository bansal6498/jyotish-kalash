/*
 * Jyotish Kalash — feature inventory used by the feature map.
 *
 * Status keys:
 *   done   = COMPLETED       fully built and working (merged to `develop`)
 *   wip    = IN PROGRESS     partly built, or built but not yet live / switched on
 *   soon   = COMING SOON     planned in docs/build, not built yet
 *   verify = TO BE VERIFIED  built, but not yet checked where it matters (device, live service)
 *
 * Sources: CLAUDE.md, docs/build/*.md, docs/build/PROGRESS.md, docs/api/*.md and the code on
 * `develop` (mobile/src/app, admin/src/router.tsx, backend Controllers) as of the date below.
 * Every node is one functionality and carries its own status.
 */
window.FEATURE_MAP = {
  generated: "2026-12-15",
  basis: "develop @ 790e025",
  branches: [
    {
      id: "account",
      name: "Onboarding & Account",
      hi: "प्रवेश और खाता",
      icon: "user",
      src: "Sub-phases 1.2 · 1.3 · 1.11 · profile setup",
      items: [
        {
          n: "Language choice on first launch",
          d: "English / हिन्दी",
          s: "done",
        },
        {
          n: "Phone OTP login",
          d: "Firebase phone auth, server-issued session",
          s: "done",
          c: [
            { n: "OTP auto-read and resend after 30 s", s: "done" },
            { n: "EN / हिं switch on the phone screen", s: "done" },
          ],
        },
        {
          n: 'Guest mode ("Skip for now")',
          d: "Kundli, matching, Panchang, horoscope without login",
          s: "done",
        },
        {
          n: "Secure session",
          d: "Short access token + rotating refresh token, stored securely",
          s: "done",
        },
        {
          n: "Offline cache and offline banner",
          d: "Saved data opens without network",
          s: "done",
        },
        { n: "Full Hindi and English interface", s: "done" },
        {
          n: "Profile setup after first login",
          d: "Name, email, city, birth details; city found from the phone location",
          s: "wip",
          c: [
            {
              n: "Name, optional email, city, date and time of birth",
              s: "done",
            },
            {
              n: "Auto-detect city from phone location",
              d: "Not yet seen on every device",
              s: "verify",
            },
            {
              n: '"Skip for now"',
              d: "Known bug: the screen returns after a skip",
              s: "wip",
            },
          ],
        },
        {
          n: "Delete my account",
          d: "In-app deletion, public web request page and owner action in admin",
          s: "done",
          c: [
            {
              n: "Personal data removed or anonymised",
              d: "Profile, birth details, addresses, orders, poojas",
              s: "done",
            },
            {
              n: "Request by email / WhatsApp, owner deletes in admin",
              s: "done",
            },
          ],
        },
        {
          n: "Forced update and maintenance screens",
          d: "App blocks on a minimum version or a maintenance message set in admin",
          s: "done",
        },
      ],
    },
    {
      id: "home",
      name: "Home",
      hi: "होम",
      icon: "home",
      src: "Home redesign 2026-12-04 / 05",
      items: [
        {
          n: "Today hero",
          d: "Greeting, date, lunar date and Moon phase",
          s: "done",
          c: [
            {
              n: "Nakshatra and yoga chips, vrat chip",
              d: "Ekadashi · Purnima · Amavasya",
              s: "done",
            },
            { n: '"Choghadiya now" tile with the next one', s: "done" },
            { n: "Change city / open full Panchang", s: "done" },
          ],
        },
        {
          n: "Book a consultation cards",
          d: "Astrologer and Vastu expert",
          s: "done",
        },
        {
          n: "Shop & services tiles",
          s: "done",
          c: [
            {
              n: "Gemstones · Rudraksha · Yantra · Puja items",
              d: "Open that Shop category",
              s: "done",
            },
            { n: "Pooja booking tile", d: "Opens the pooja list", s: "done" },
            { n: "Remedies tile", d: 'Tagged "Soon"', s: "soon" },
          ],
        },
        {
          n: "Free tools row",
          d: "Kundli · Matching · Horoscope · Panchang",
          s: "done",
        },
        {
          n: "Daily horoscope card with sign picker",
          d: "Defaults to the Moon sign",
          s: "done",
        },
        {
          n: "Today's guidance",
          d: "Vastu tip of the day and the weekday graha mantra",
          s: "done",
        },
        {
          n: "Notification bell",
          d: "Opens the in-app inbox with unread badge",
          s: "done",
        },
      ],
    },
    {
      id: "kundli",
      name: "Kundli (Birth Chart)",
      hi: "कुंडली",
      icon: "chart",
      src: "Sub-phase 1.5 · Kundli redesign · Dosha · Transits · Numerology",
      items: [
        {
          n: "Birth details form",
          s: "done",
          c: [
            {
              n: 'Name, gender, date and time wheels, "time not known"',
              s: "done",
            },
            {
              n: "Place search",
              d: "549,061 Indian places (GeoNames)",
              s: "done",
            },
            { n: "Quick pick of saved people and progress bar", s: "done" },
            {
              n: "Use my current location",
              d: "Phone location → nearest place; not yet seen on every device",
              s: "verify",
            },
          ],
        },
        {
          n: "Saved Kundlis",
          d: "Up to 10 per user",
          s: "done",
          c: [
            { n: "Save, edit and delete", s: "done" },
            {
              n: "Duplicate birth detection",
              d: "Opens the saved one instead",
              s: "done",
            },
            { n: "Guest Kundli preview (not stored)", s: "done" },
          ],
        },
        {
          n: "Birth chart",
          d: "North Indian chart",
          s: "done",
          c: [
            { n: "D1 Lagna, Chandra and Surya charts", s: "done" },
            { n: "Divisional charts D2 · D3 · D7 · D9 · D10 · D12", s: "done" },
            {
              n: "D30 chart",
              d: "Left out until the API provides it",
              s: "soon",
            },
          ],
        },
        {
          n: "Planets",
          d: "Sign, degree, dignity, retrograde and combust",
          s: "done",
        },
        {
          n: "Vimshottari Dasha",
          d: "Mahadasha → Antardasha → Pratyantar, running period marked",
          s: "done",
        },
        {
          n: "Dosha analysis",
          s: "done",
          c: [
            {
              n: "Manglik dosha",
              d: "Basic rule; refinement awaits the astrologer",
              s: "done",
            },
            {
              n: "Kaal Sarp dosha",
              d: "Full / partial, type, Udit / Anudit",
              s: "done",
            },
          ],
        },
        {
          n: "Transits (Gochar)",
          s: "done",
          c: [
            { n: "Shani Sade Sati — phases and status", s: "done" },
            { n: "Shani Dhaiya (Kantak / Ashtama)", s: "done" },
            { n: "Lifetime Saturn timeline (birth to 100)", s: "done" },
          ],
        },
        {
          n: "Numerology",
          d: "Mulank, Bhagyank and friendly / enemy numbers",
          s: "done",
        },
        { n: "Birth details and Panchang at birth", s: "done" },
        {
          n: "Kundli PDF",
          d: "Save to phone or share; Hindi / English",
          s: "done",
          c: [
            {
              n: "Avakahada Chakra, charts, planets, dashas, bhavas",
              s: "done",
            },
          ],
        },
        { n: '"Expert advice · Book" link on every tab', s: "done" },
        {
          n: "Chart and dasha interpretation text",
          d: "Left out until the API provides it",
          s: "soon",
        },
        {
          n: "Personal remedies in the Kundli",
          d: "Left out until the API provides it",
          s: "soon",
        },
      ],
    },
    {
      id: "matching",
      name: "Kundli Matching",
      hi: "कुंडली मिलान",
      icon: "rings",
      src: "Sub-phase 1.5 · matching redesign",
      items: [
        {
          n: "Match form",
          d: "Saved profile or typed details for each side",
          s: "done",
        },
        {
          n: "Ashtakoota Guna Milan (36 points)",
          d: "Score ring and verdict",
          s: "done",
          c: [
            { n: "8 kootas with meaning and both values", s: "done" },
            {
              n: "Nadi and Bhakoot dosha with approved cancellations",
              s: "done",
            },
            { n: "Manglik comparison", s: "done" },
          ],
        },
        { n: "Birth details side by side", s: "done" },
        {
          n: "Saved matches",
          d: "Last 50 per user",
          s: "done",
          c: [
            { n: "Edit (recalculates) and delete", s: "done" },
            { n: "Favourites", d: "Kept on the device only", s: "done" },
          ],
        },
        { n: "Guest match (not stored)", s: "done" },
      ],
    },
    {
      id: "panchang",
      name: "Panchang & Choghadiya",
      hi: "पंचांग",
      icon: "sun",
      src: "Sub-phase 1.5 · Choghadiya 2026-12-04",
      items: [
        {
          n: "Daily Panchang",
          d: "Matches drikpanchang within 3 minutes on reference dates",
          s: "done",
          c: [
            {
              n: "Tithi, nakshatra, yoga, karana, vara, month and paksha",
              s: "done",
            },
            { n: "Sunrise and sunset", s: "done" },
            { n: "Rahu Kaal, Yamaganda, Gulika and Abhijit", s: "done" },
          ],
        },
        {
          n: "City search and date navigation",
          d: "Previous / next day and date picker",
          s: "done",
        },
        {
          n: "Choghadiya",
          d: '8 day + 8 night muhurtas, "Now" marked',
          s: "done",
        },
      ],
    },
    {
      id: "horoscope",
      name: "Horoscope (Rashiphal)",
      hi: "राशिफल",
      icon: "star",
      src: "Sub-phase 1.5 · periods · horoscope automation",
      items: [
        {
          n: "Horoscope for 12 signs",
          s: "done",
          c: [
            { n: "Daily, Monthly and Yearly", s: "done" },
            { n: "Moon sign pre-selected and marked", s: "done" },
            {
              n: "Sections",
              d: "Overview, love, career, money, health, lucky number and colour, key dates",
              s: "done",
            },
          ],
        },
        {
          n: "Automatic Rashiphal writing",
          d: "Built; no text service connected on staging yet",
          s: "wip",
          c: [
            { n: "Daily sky data (VedAstro, 06:00 IST)", s: "done" },
            { n: "Gochara fact sheet per sign", s: "done" },
            { n: "Quality checks with up to 2 rewrites", s: "done" },
            { n: "Different remedy for each sign", s: "done" },
            {
              n: "Once-a-day scheduler",
              d: "Daily 3 days ahead; monthly and yearly in advance",
              s: "done",
            },
            {
              n: "Text service connection (Gemini / Groq)",
              d: "Key and choice pending",
              s: "wip",
            },
            {
              n: "Vedha and eclipse rules",
              d: "Awaiting the astrologer",
              s: "soon",
            },
          ],
        },
        {
          n: "Astrologer approval before publish",
          d: "See Admin › Horoscopes",
          s: "done",
        },
      ],
    },
    {
      id: "consult",
      name: "Consultations",
      hi: "परामर्श",
      icon: "chat",
      src: "Sub-phase 1.6 (merged)",
      items: [
        {
          n: "Astrologer card and session types",
          d: "Audio / video, 30 min, fixed price",
          s: "done",
        },
        {
          n: "Slot booking",
          d: "Date, time, birth profile and question",
          s: "done",
          c: [
            {
              n: "Live slot calendar",
              d: "14 days ahead, 2 h notice",
              s: "done",
            },
            { n: "Double-booking protection", s: "done" },
            { n: "Guests browse slots, log in to book", s: "done" },
          ],
        },
        { n: "My consultations", d: "Upcoming · Past · Cancelled", s: "done" },
        {
          n: "Booking detail",
          s: "done",
          c: [
            { n: "Countdown to the session", s: "done" },
            {
              n: "Join on Google Meet",
              d: "From 15 min before; not yet seen on a device",
              s: "verify",
            },
            { n: "Cancel (24 h) and reschedule once (12 h)", s: "done" },
          ],
        },
        {
          n: "Consultation flow in Hindi",
          d: "Built; checked in English only",
          s: "verify",
        },
        {
          n: "Pay to confirm a booking",
          d: "Slot is held, then confirmed on payment; no real Razorpay test run yet",
          s: "verify",
        },
      ],
    },
    {
      id: "shop",
      name: "Shop",
      hi: "दुकान",
      icon: "bag",
      src: "Sub-phase 1.9 (merged to develop)",
      items: [
        {
          n: "Product catalogue",
          s: "done",
          c: [
            { n: "Gemstones", s: "done" },
            { n: "Rudraksha and malas", s: "done" },
            { n: "Yantras", s: "done" },
            { n: "Puja essentials", s: "done" },
          ],
        },
        { n: "Shop home, search and product list", s: "done" },
        {
          n: "Product detail",
          d: "Gallery, benefits, certificate info",
          s: "done",
        },
        { n: "Cart", d: "Prices always set by the server", s: "done" },
        {
          n: "Checkout with saved address",
          d: "Stock held while paying; no real Razorpay test run yet",
          s: "verify",
        },
        {
          n: "My orders",
          s: "done",
          c: [
            { n: "Status timeline and tracking number", s: "done" },
            {
              n: "GST invoice download",
              d: "Layout awaits the accountant",
              s: "verify",
            },
            { n: "Cancel before packing with refund", s: "done" },
            {
              n: "Sell-out protection",
              d: "Two buyers for the last unit; auto-refund after sell-out",
              s: "done",
            },
          ],
        },
        {
          n: "Shipping and GST values",
          d: "Placeholders (₹99, free from ₹999); owner to set rates and HSN codes",
          s: "wip",
        },
      ],
    },
    {
      id: "pooja",
      name: "Pooja & Remedies",
      hi: "पूजा",
      icon: "flame",
      src: "Sub-phase 1.10 (merged to develop)",
      items: [
        { n: "Pooja list and detail", s: "done" },
        {
          n: "Date choice and participant details",
          d: "Names, gotra, sankalp",
          s: "done",
        },
        {
          n: "Payments",
          d: "No real Razorpay test run yet",
          s: "verify",
          c: [
            { n: "Pay advance or in full", s: "verify" },
            { n: "Pay the balance later, with reminders", s: "verify" },
          ],
        },
        {
          n: "My poojas and booking screen",
          d: "Cancel with the fee kept",
          s: "done",
        },
        { n: "Rebook with the same details", s: "done" },
        {
          n: "Completion certificate download",
          d: "PDF, private to its owner",
          s: "done",
        },
        {
          n: "Placeholder poojas",
          d: "Three seeded poojas, prices and places to be replaced in admin",
          s: "wip",
        },
        { n: "Remedies section", d: 'Home tile tagged "Soon"', s: "soon" },
      ],
    },
    {
      id: "payments",
      name: "Payments",
      hi: "भुगतान",
      icon: "card",
      src: "Sub-phase 1.7 (merged to develop)",
      items: [
        {
          n: "Razorpay checkout (UPI, cards)",
          d: "Android and iPhone; not on web. Test-mode run pending",
          s: "verify",
        },
        {
          n: "Server-side payment verification",
          d: "Signature check + idempotent webhooks",
          s: "done",
        },
        {
          n: "Recovery of interrupted payments",
          d: "Reconcile job every 15 min",
          s: "done",
        },
        {
          n: "Refunds",
          d: "Owner only, full or partial; automatic on sell-out and cancels",
          s: "done",
        },
        { n: "Payment history in Profile", s: "done" },
        {
          n: "Receipt PDF download",
          d: "Receipt data ready; PDF not built",
          s: "soon",
        },
      ],
    },
    {
      id: "notify",
      name: "Notifications",
      hi: "सूचनाएँ",
      icon: "bell",
      src: "Sub-phase 1.8 (merged to develop)",
      items: [
        {
          n: "Push notifications in the user’s language",
          d: "Firebase Cloud Messaging; not yet run against real FCM",
          s: "verify",
        },
        {
          n: "Consultation alerts",
          s: "done",
          c: [
            { n: "Booked, Meet link added, cancelled", s: "done" },
            {
              n: "Reminders 24 h and 15 min before",
              d: "Sent once, even after restarts",
              s: "done",
            },
          ],
        },
        { n: "Order and pooja updates", s: "done" },
        { n: "In-app inbox with unread badge", s: "done" },
        { n: "Tap to open the right screen (deep links)", s: "verify" },
        {
          n: "Notification preferences",
          d: "Marketing off by default",
          s: "done",
        },
        {
          n: "Hindi notification text",
          d: "Machine-written; astrologer to read",
          s: "verify",
        },
      ],
    },
    {
      id: "profile",
      name: "Profile & Settings",
      hi: "प्रोफ़ाइल",
      icon: "gear",
      src: "Sub-phases 1.3 · 1.4",
      items: [
        { n: "Edit profile", s: "done" },
        { n: "Family birth profiles", d: "Up to 10, one primary", s: "done" },
        {
          n: "Saved addresses",
          d: "Up to 20, all 36 states and UTs",
          s: "done",
        },
        { n: "Language switch", s: "done" },
        {
          n: "Payment history",
          d: "List and detail for every payment",
          s: "done",
        },
        { n: "Notification settings", s: "done" },
        { n: "Delete my account", s: "done" },
        { n: "Log out", s: "done" },
        {
          n: "Help & support",
          d: "Call, WhatsApp, email and policy links; not yet seen on a device",
          s: "verify",
        },
        { n: "About", d: "Version, server status, GeoNames credit", s: "done" },
      ],
    },
    {
      id: "admin",
      name: "Admin Panel",
      hi: "एडमिन पैनल",
      icon: "shield",
      src: "Sub-phases 1.4 – 1.11 · horoscope automation",
      items: [
        {
          n: "Admin sign-in and roles",
          d: "Owner and Astrologer; Hindi / English",
          s: "done",
        },
        {
          n: "Dashboard",
          d: "Revenue and pending orders are live; today’s bookings card still a placeholder",
          s: "wip",
        },
        {
          n: "App users",
          s: "done",
          c: [
            { n: "Search and user detail", s: "done" },
            { n: "Block / unblock", s: "done" },
            { n: "View a user's Kundli", s: "done" },
            { n: "Delete account on request", d: "Owner only", s: "done" },
          ],
        },
        {
          n: "Horoscope management",
          s: "done",
          c: [
            { n: "Daily, Monthly and Yearly calendars", s: "done" },
            {
              n: "Bilingual editor, copy previous, publish or schedule",
              s: "done",
            },
            { n: '"To review" queue, section edit and Regenerate', s: "done" },
            {
              n: "Version history",
              d: "API ready; no admin screen yet",
              s: "wip",
            },
          ],
        },
        {
          n: "Consultation management",
          s: "done",
          c: [
            { n: "Session types, durations and prices", s: "done" },
            { n: "Weekly hours, blocked periods and rules", s: "done" },
            { n: "Bookings list and calendar", s: "done" },
            { n: "Booking detail with Kundli summary", s: "done" },
            { n: "Meet link, notes, complete, no-show, cancel", s: "done" },
          ],
        },
        { n: "Astrologer profile", d: "Photo, bio, languages", s: "done" },
        {
          n: "App settings",
          d: "Support contacts, links, maintenance message, minimum version",
          s: "done",
        },
        { n: "Admin accounts", d: "Owner only", s: "done" },
        { n: "Audit log with filters", s: "done" },
        {
          n: "Secure image uploads",
          d: "Resized, metadata stripped",
          s: "done",
        },
        {
          n: "Payments and refunds",
          d: "List, detail, full or partial refund (owner)",
          s: "done",
        },
        {
          n: "Shop management",
          s: "done",
          c: [
            {
              n: "Categories and products with Hindi / English text and images",
              s: "done",
            },
            { n: "Stock, GST rate and HSN code per product", s: "done" },
            {
              n: "Orders board: pack, ship with tracking, cancel and refund",
              s: "done",
            },
            { n: "Printed packing slip", s: "done" },
          ],
        },
        {
          n: "Pooja management",
          s: "done",
          c: [
            { n: "Pooja catalogue, places and prices", s: "done" },
            { n: "Bookings, schedule and completion", s: "done" },
            { n: "Certificate upload", s: "done" },
          ],
        },
        {
          n: "Send announcements",
          d: "Compose, preview, send, history",
          s: "done",
        },
        { n: "Sign-in lockout and inactive-account messages", s: "done" },
      ],
    },
    {
      id: "platform",
      name: "Platform & Release",
      hi: "प्लेटफ़ॉर्म",
      icon: "cloud",
      src: "Sub-phases 1.1 · 1.11 · 1.12 · iOS · Web",
      items: [
        {
          n: "Apps",
          s: "wip",
          c: [
            {
              n: "Android app",
              d: "Development and preview (APK) builds from EAS",
              s: "done",
            },
            {
              n: "iPhone build",
              d: "Runs on a real iPhone; push and TestFlight pending",
              s: "wip",
            },
            {
              n: "Web app (PWA)",
              d: "Built; not deployed, web OTP not set up",
              s: "wip",
            },
          ],
        },
        {
          n: "Astrology engine",
          s: "done",
          c: [
            {
              n: "VedAstro behind our own provider layer",
              d: "Lahiri, mean node; results cached",
              s: "done",
            },
            { n: "Own calculation engine", d: "Phase 2", s: "soon" },
          ],
        },
        {
          n: "Cloud and delivery",
          s: "wip",
          c: [
            {
              n: "Staging on Azure (API + admin)",
              d: "Manual deploy script; last deployed 2026-12-15",
              s: "done",
            },
            { n: "CI: build, lint and tests on every PR", s: "done" },
            { n: "Automatic deploys from GitHub", s: "soon" },
            { n: "Production environment and domains", s: "soon" },
            { n: "Over-the-air app updates", s: "soon" },
          ],
        },
        {
          n: "Hardening (1.11)",
          s: "wip",
          c: [
            {
              n: "Security review (OWASP API Top 10) and dependency scans",
              s: "done",
            },
            {
              n: "Rate limits, headers, admin and web security policies (CSP, HSTS)",
              s: "done",
            },
            { n: "Forced update and maintenance screens", s: "done" },
            {
              n: "Monitoring and alerts",
              d: "App Insights and alert rules written; not yet seen firing",
              s: "verify",
            },
            {
              n: "Crash reporting (Crashlytics)",
              d: "Needs a native build; first reports unchecked",
              s: "verify",
            },
            {
              n: "Load test (200 users)",
              d: "Script and local run done; not run on staging",
              s: "done",
            },
            {
              n: "Device release checklist",
              d: "3 phones, English and Hindi; not yet run",
              s: "soon",
            },
          ],
        },
        { n: "Play Store release and store kit", s: "soon" },
        {
          n: "Multi-astrologer support",
          d: "Data model ready; product later",
          s: "soon",
        },
      ],
    },
  ],
  outOfScope: [
    "Academy / courses",
    "Live chat or per-minute calls",
    "Festival calendar",
    "Muhurat finder",
    "Pooja live streams / recordings",
  ],
};
