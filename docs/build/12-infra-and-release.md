# 1.12 — Azure infrastructure, deployment and Play Store release

## Goal
Staging and production running on Azure within budget, automatic deployments, and everything needed to publish on the Play Store.

## Inputs
Azure subscription, domain (`jyotishkalash.com`) with DNS access, Play Console organization account, Razorpay live keys (after activation), privacy policy / terms / refund policy text approved by the owner, store screenshots and graphics approved.

## Scope
1. **Infrastructure as code** (`infra/`, Bicep), region Central India, separate resource groups for staging and production:
   - App Service plan (Linux, smallest tier that fits; B1 for staging, B1/B2 for prod — show the cost) + Web App for the API
   - Azure SQL (serverless or Basic/S0 — compare cost), automated backups
   - Storage account (images, certificates — private container with SAS), CDN for public images
   - Key Vault (managed identity access from the API), Application Insights + Log Analytics
   - Static Web Apps for admin (custom domain `admin.`)
   - Budget alert at ₹10k / month on the subscription
2. **Deployment**
   - GitHub Actions: `develop` → staging, `main` → production (with manual approval environment); run EF migrations as a deployment step with a backup first.
   - Custom domains with managed certificates: `api.jyotishkalash.com`, `admin.jyotishkalash.com`, staging equivalents.
   - Razorpay webhook URLs registered for staging and production.
3. **Mobile release**
   - EAS `production` profile builds an Android App Bundle; version code auto-increment; Play App Signing enabled.
   - EAS Update channel for over-the-air fixes (JS-only changes), mapped to app versions.
   - GitHub Action (manual trigger) to build and submit to the Play internal testing track.
4. **Store kit** (`docs/store/`)
   - Listing text in English and Hindi: app name, short description (80 chars), full description, keywords in text, what's new.
   - Screenshot list (phone, 6–8), feature graphic 1024×500, icon 512×512 — Claude prepares the specification; designer/owner supplies images.
   - Data safety form answers matching actual data collected (phone, name, birth details, location from place search, purchase history, device ids for push), sharing with processors (Firebase, Razorpay, VedAstro), encryption in transit, deletion available.
   - Content rating questionnaire answers; target audience 18+; astrology disclaimer text in app and listing.
   - Privacy policy, terms, refund/cancellation policy, contact page — hosted on `jyotishkalash.com` (simple static site in `docs/site/` deployed to Static Web Apps).
5. **Go-live checklist** `docs/go-live.md`: switch to live Razorpay keys, production Firebase config, admin passwords rotated, backups verified, alerts on, support email monitored, rollback plan.

## Acceptance criteria
- [ ] `az deployment` from Bicep creates staging and production from scratch.
- [ ] Merge to `develop` deploys staging automatically; production needs approval.
- [ ] Production build installs from the Play internal testing track and completes a real ₹1 test payment (refunded).
- [ ] Monthly cost estimate documented and within ₹8–12k.
- [ ] Store kit complete and reviewed by the owner.

## Prompt
```
Read CLAUDE.md and docs/build/12-infra-and-release.md.
First show me the Azure resources with tier and monthly cost estimate and wait for approval.
Then implement sub-phase 1.12 on branch feature/1.12-infra-release.
Do not switch anything to live payment keys or submit to production without my explicit approval.
Finish with the report from CLAUDE.md §7 and update PROGRESS.md.
```
