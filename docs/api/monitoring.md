# Monitoring and alerts

## What is collected

- **Application Insights** via the Microsoft OpenTelemetry distro (`Api/Http/Telemetry.cs`, package `Microsoft.OpenTelemetry`).
  It turns on only when `APPLICATIONINSIGHTS_CONNECTION_STRING` is set, so it is off locally and in tests.
  - Requests: every API call except `/api/v1/health*`, with exceptions recorded. The path is logged in its redacted form
    (`LogPaths.Redact`), so no phone numbers or tokens end up in URLs.
  - Dependencies: SQL, VedAstro, Razorpay, Firebase and Blob calls (HttpClient and SqlClient instrumentation).
  - Exceptions: unhandled errors are added to the request span by `ExceptionHandler`.
  - Custom counters (meter `JyotishKalash`): `jk.astrology.failures` (every VedAstro error, timeout or bad response, by
    method) and `jk.webhook.failures` (a stored Razorpay event that could not be processed, by event type).
  - Logs stay in Serilog (App Service log stream). They are not sent to Application Insights, because that path cannot
    filter by level and would cost more than the free 5 GB a month.
  - The App Service Application Insights agent is **not** enabled. Running it alongside the distro would duplicate telemetry.
- **Firebase Crashlytics** in the Android/iOS app (`mobile/src/lib/crashReporting.ts`). It catches native crashes and
  unhandled JS errors (fatal), plus unhandled promise rejections in release builds (non-fatal). Reports carry the app
  version and build number (release tracking), an `appEnv` attribute (staging/production) and our internal user id, never
  the phone number. Collection is off in debug builds (`firebase.json`). Needs a new native build (EAS preview or
  production); an older dev client simply reports nothing.

## Health endpoints

| Endpoint                   | Use                                                        | Response                                                                                                                  |
| -------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/health`       | Liveness: App Service health check (restarts the instance) | 200 while the process runs                                                                                                |
| `GET /api/v1/health/ready` | Readiness: the availability test                           | 200 `healthy`/`degraded`; **503** when the database is unreachable. VedAstro down = `degraded` (cached data still served) |

The VedAstro check result is cached for 5 minutes, so the probe does not use up the VedAstro quota.

## Alerts (staging Bicep: `infra/staging/main.bicep`, section "Alerts")

All alerts email `alertEmail` (default: the owner admin email) through the action group `ag-jk-<env>`.

| Alert                     | Fires when                                                                                                          | Severity |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------- |
| `alert-jk-api-down-<env>` | Availability test on `/api/v1/health/ready` fails from 2 of 3 locations (Singapore, Hong Kong, Japan; every 15 min) | 0        |
| `alert-jk-errors-<env>`   | More than 10 responses with status ≥ 500 in 5 minutes                                                               | 1        |
| `alert-jk-vedastro-<env>` | More than 5 `jk.astrology.failures` in 15 minutes                                                                   | 2        |
| `alert-jk-webhooks-<env>` | Any `jk.webhook.failures` in 15 minutes                                                                             | 1        |

Alerts resolve by themselves when the condition clears. Standard availability tests are billed per run, which is why
there are 3 locations every 15 minutes. Check the current Azure Monitor price before adding locations.

## Testing that alerts fire (staging, after the next deploy from `develop`)

Do this once after the alerts are deployed, and record the result in `docs/build/PROGRESS.md`.

1. **VedAstro failures and error spike.** Set the app setting `VedAstro__BaseUrl` to `https://127.0.0.1:9/api/`, restart,
   then make 15 Kundli preview calls with new birth details (each one fails with 503). Within about 15 minutes, expect two
   emails: errors and VedAstro. Restore the setting afterwards.
2. **Webhook failure.** Sign a well-formed but unprocessable event with the staging webhook secret, then post it.
   For example, a `payment.captured` with `"payload": {}`:
   `sig=$(printf '%s' "$body" | openssl dgst -sha256 -hmac "$secret" | cut -d' ' -f2)`, then
   `curl -X POST https://<apiHost>/api/v1/webhooks/razorpay -H "X-Razorpay-Signature: $sig" -H 'x-razorpay-event-id: evt_alert_test_1' -H 'Content-Type: application/json' -d "$body"`.
   Expect the webhooks email within 15 minutes. The event is stored with its error. Reconciliation retries it, up to 10
   attempts, so the alert may fire again for a while. Afterwards, mark it handled:
   `UPDATE WebhookEvents SET Attempts = 10 WHERE EventId = 'evt_alert_test_1'`. Unit test for this body:
   `A_signed_but_unprocessable_webhook_is_stored_with_its_error_and_counted`.
3. **API down.** `az webapp stop -g <rg> -n <app>`; within 30 minutes expect the API-down email; then `az webapp start`.

Live view during load or tests: Application Insights → Live metrics.
