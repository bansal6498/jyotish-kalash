# API load test (k6)

`api-load.js` simulates about **200 people using the app at the same time**: daily horoscope and Panchang (Home),
their **cached** Kundli, the shop list and a product, and consultation slots, with 2–8 s of reading between steps.
It ramps to `PEAK_VUS` (default 200) in 1 minute, holds 3 minutes, then ramps down.

Thresholds (the run fails if any is missed): under 1 % failed requests; p95 under 500 ms for horoscope, Kundli (cached),
products, product and slots; p95 under 800 ms for Panchang (cached per place and date; the first call per place calls
VedAstro).

k6 runs from the official Docker image, so nothing needs installing: `docker run grafana/k6`.

## Local run

The local API needs its rate limits raised, because every virtual user shares one IP and one test account. The
production limits stay as they are: real users each have their own IP and account.

1. Start SQL Server (`docker compose up -d` in the repo root) and the API in Release mode, with quiet logs and the limits
   raised:

   ```bash
   cd backend/src/JyotishKalash.Api
   ASPNETCORE_ENVIRONMENT=Development Serilog__MinimumLevel__Default=Warning \
     RateLimiting__GlobalPermitLimit=1000000 RateLimiting__AstrologyPermitLimit=1000000 \
     RateLimiting__AuthRefreshPermitLimit=1000 \
     dotnet run -c Release --no-launch-profile -- --urls http://0.0.0.0:5090
   ```

2. Create the throwaway test user (local database only), warm its Kundli and today's Panchang for the five places:

   ```bash
   infra/loadtest/seed-local.sh /tmp/jk-load.env http://localhost:5090
   ```

3. Run k6:

   ```bash
   docker run --rm -v "$PWD/infra/loadtest:/scripts" --env-file /tmp/jk-load.env \
     -e BASE_URL=http://host.docker.internal:5090 grafana/k6 run /scripts/api-load.js
   ```

4. Remove the test user: `infra/loadtest/cleanup-local.sh /tmp/jk-load.env`.

## Staging

Not run as part of 1.11 (decision: script and local run only). Before running against staging, agree a time with the
owner. Staging is a single B1 instance and a Basic database, smaller than production will be. The run also needs a test
account's refresh token (log in on a test phone and copy it from a debug build), and raised rate limits on staging for
the duration. Then pass `BASE_URL=https://<apiHost>` and watch Application Insights (Live Metrics) while it runs.

## Results

Local runs: Apple M1, 8 GB, API in Release on the same machine as SQL Server (Docker) and k6 (Docker), 200 virtual
users, 4 m 30 s. VedAstro is the real API. Local numbers prove the code path (caching, no N+1, limits); they are not a
promise for the B1 staging plan, which has one core.

| Date       | Commit               | Requests | Failed            | p95 horoscope | p95 Panchang | p95 Kundli | p95 products | p95 product | p95 slots | Result |
| ---------- | -------------------- | -------- | ----------------- | ------------- | ------------ | ---------- | ------------ | ----------- | --------- | ------ |
| 2026-12-15 | `58819a9`            | 14,523   | 13.3 % (Panchang) | 10 ms         | 9.9 s        | 19 ms      | 13 ms        | 12 ms       | 16 ms     | Fail   |
| 2026-12-15 | `58819a9` + gate fix | 15,531   | 0 %               | 9 ms          | 4 ms         | 18 ms      | 12 ms        | 12 ms       | 16 ms     | Pass   |

**Run 1: cold Panchang stampede (fixed).** Only the Kundli had been warmed. At ramp-up, dozens of users missed the cache
for the same place and day at once, and each request called VedAstro. A cold Panchang takes 7–26 s at VedAstro (several
calls), so the calls queued behind the VedAstro rate limit, hit the 10 s timeout and opened the circuit breaker. After that,
every place not yet cached failed in about 3 ms with 503, and only Delhi was ever cached: 80 % of Panchang requests failed.
In production the same would happen every day just after midnight IST. Fix: `PanchangService` now lets one request per
place and day (per API instance) ask the provider while the others wait and then read the saved row (`PanchangMissGate`).
It also remembers a provider failure for 30 s, so the waiting requests fail fast (or get an older cached row) instead of
retrying one by one. Unit tests: 20 concurrent misses make 1 provider call; a failure is not retried within 30 s. The cold
stampede was not re-run against VedAstro, to spare the paid quota; the unit test covers it.

**Run 2: warm cache.** Every endpoint answered from our database: no failures, p95 under 20 ms, about 54 requests/s
(200 users with 2–8 s of reading between steps).
