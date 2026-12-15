# Play Console: account deletion and data safety

Google Play requires apps that let users create an account to offer deletion **in the app** and on a **web page** that works
without the app. Both exist:

- In the app: **Profile → Settings → Delete my account**.
- Web page (enter this in Play Console → App content → Data deletion → "Delete account URL"):
  `https://<customer web host>/account-deletion.html`. Staging: the `webHost` output of `infra/staging/main.bicep`.
  Use the production host once production exists.

The page explains both routes in English and Hindi, lists what is deleted and kept, and shows the support email, WhatsApp
and phone from `GET /app-config` (set them in the admin panel under Settings before submitting).

## Data safety answers that follow from this

- Users can request that data be deleted: **Yes** (in-app and web).
- Data deleted: name, phone number, email, gender, birth details, addresses, matching reports, notifications, device tokens.
- Data kept after deletion, and why: payment, order and booking records without personal details, for accounting and tax
  (generally 8 years). Say so in the privacy policy as well.
- Crash data (Firebase Crashlytics) is linked to an internal user id, never the phone number; it is cleared from new
  reports at logout and expires under Firebase's own retention (90 days).
