# 1.11 — Hardening: security, testing, monitoring, performance, privacy

## Goal
Make the complete Phase 1 product production-ready before release.

## Scope
1. **Security review**
   - Walk every endpoint: auth policy, ownership checks (a user can only see their own data), input validation, server-side pricing.
   - OWASP API Top 10 checklist written to `docs/security-review.md` with findings and fixes.
   - Security headers on admin; HTTPS only; CORS locked to admin domain.
   - Dependency vulnerability scan in CI (`dotnet list package --vulnerable`, `npm audit`), GitHub Dependabot enabled.
2. **Account deletion (Play Store requirement)**
   - In-app "Delete my account" with confirmation; `DELETE /me` anonymises personal data, revokes tokens, deletes device tokens; keeps legally required order/payment records with personal fields removed.
   - Public web page (simple form or instructions) for deletion requests from outside the app.
3. **Testing**
   - Fill test gaps: target ≥ 70% coverage on Application layer business rules.
   - End-to-end checklist `docs/test-checklist.md` covering every user and admin flow, in both languages, on 3 Android phones (low/mid/high).
   - Load test the main read endpoints (Kundli cached, Panchang, products, slots) for ~200 concurrent users on staging; record results.
4. **Monitoring**
   - Application Insights: requests, dependencies (VedAstro, Razorpay, Firebase), exceptions; alerts for error spikes, VedAstro failures, webhook failures, API down.
   - Firebase Crashlytics in the mobile app; release tracking per version.
   - Health checks endpoint including DB and VedAstro reachability.
5. **Performance**
   - App start < 3 s on mid-range phone; images optimised and cached; lists virtualised.
   - DB indexes for common queries; no N+1 queries; response compression.
6. **Resilience**
   - Forced-update check using `minimumAppVersion` from `/app-config`; maintenance mode message.
   - Graceful handling of VedAstro/Razorpay outages verified.
7. **Accessibility and polish**: content labels, contrast, font scaling, Hindi text overflow checks, empty states everywhere.

## Acceptance criteria
- [ ] Security review document complete, all high/critical items fixed.
- [ ] Account deletion works in app and via the web page.
- [ ] Test checklist passed on 3 devices in both languages.
- [ ] Alerts fire in a test (simulated failure).
- [ ] No critical or high vulnerabilities in dependency scans.

## Prompt
```
Read CLAUDE.md and docs/build/11-hardening.md.
Implement sub-phase 1.11 on branch feature/1.11-hardening. Start with the security review and list findings
before fixing them. Finish with the report from CLAUDE.md §7 and update PROGRESS.md.
```
