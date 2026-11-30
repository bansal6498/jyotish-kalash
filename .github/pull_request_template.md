## Sub-phase

<!-- e.g. 1.1 — Repo scaffold, tooling and CI (docs/build/01-repo-and-tooling.md) -->

## What changed

-

## How to test

1.

## Checklist

- [ ] Branch is `feature/<subphase-id>-<short-name>` and targets `develop`
- [ ] `dotnet build` and `dotnet test` pass (backend)
- [ ] `npm run lint` and `npm run typecheck` pass in `admin/` and `mobile/`
- [ ] New endpoints appear in Swagger with request/response examples
- [ ] New user-facing strings exist in both `en` and `hi`
- [ ] No secrets committed; `.env.example` files updated
- [ ] EF Core migration added for any schema change (never edit an applied one)
- [ ] `docs/build/PROGRESS.md` updated
