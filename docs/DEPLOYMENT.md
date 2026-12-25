# Firebase App Hosting Deployment Runbook

## Scope

Runbook for Hearth runtime deployment on Firebase App Hosting with live `/api/*` backend routes.

## Preconditions

- Branch: `backend-live-metadata-foundation` (or approved release branch).
- CI green for lint, API tests, and build.
- Required secrets configured in Firebase App Hosting:
  - `MEDIA_PROVIDER_API_KEY` or `MEDIA_PROVIDER_READ_TOKEN`
  - `API_TIMEOUT_MS`
  - `API_RATE_LIMIT_TOKENS_PER_SEC`
  - `API_RATE_LIMIT_BURST`
  - `API_RATE_LIMIT_SCOPE_WEIGHTS`
  - `APP_ID`
- Legacy fallback vars if token bucket is intentionally not configured:
  - `API_RATE_LIMIT_WINDOW_MS`
  - `API_RATE_LIMIT_MAX`
- Firestore rules and indexes deployed for v2 schema compatibility.

## Pre-Deploy Checklist

1. Confirm base-path assumptions are removed (`/hearthMVP` should not be required).
2. Confirm service worker bypasses `/api/*` and `version.json` cache behavior is safe.
3. Smoke test endpoints locally or in preview:
   - `GET /api/health`
   - `GET /api/search?q=severance&type=show&page=1`
   - `GET /api/media/tmdb/95396?type=show`
4. Validate add flow in preview:
   - search -> select -> enrich -> save
   - manual fallback still saves
5. Validate show/movie details behavior in preview:
   - show opens to latest in-progress season + next unwatched episode
   - show details do not render bottom "Mark Watched"/"Back to Shelf" CTA
   - movie details still render bottom status CTA and can toggle status

## Deploy Steps

1. Merge approved release commit to deploy branch.
2. Trigger Firebase App Hosting deploy for preview.
3. Run smoke checks against preview URL.
4. Promote to production.
5. Verify production smoke checks and primary user journey.

## Post-Deploy Validation

- App loads at root path (`/`).
- Search latency and error rate within expected bounds.
- Add flow writes v2 records successfully.
- Show details resume at expected season/episode from `episodeProgress`.
- Show progress updates remain episode-driven (no show-level status CTA).
- Movie status toggle remains functional in details modal.
- Metadata refresh action works on existing provider-backed items.
- No stale UI caused by service worker cache.

## Rollback Plan

Trigger rollback if any of these occur:

- Persistent 5xx from API routes.
- Add flow cannot save items.
- Firestore rules reject expected writes.

Rollback steps:

1. Re-deploy last known good release in Firebase App Hosting.
2. Confirm `GET /api/health` and add flow behavior.
3. Keep current release disabled while root cause is investigated.
4. Document incident with request IDs and failing route details.

## Observability Minimum

Track at minimum:

- API availability
- p95 latency for `/api/search` and `/api/media/*`
- 4xx/5xx rates by route
- Rate limit rejections
- Metadata refresh failures

## Cutover Sign-Off

Production cutover is complete when:

- Pre-deploy and post-deploy checklists are fully green.
- Rollback path validated in a controlled test.
- On-call owner confirms monitoring and alert routing.

## Classification

Demo visitor additions use `/api/media/classify-demo` with verified anonymous Firebase auth. The route shares the public classification cache and global Gemini budget, skips catalog and household writes, and uses the same Gemini configuration below. Curated seeds do not trigger inference.

Optional Gemini classification remains gated on the rollout checks in the [implementation record](open/issue-020-implementation-record.md) and #21. `GEMINI_DAILY_REQUEST_LIMIT` defaults to 20 provider attempts per day, includes retries, and has a hard ceiling of 100; setting it to 0 disables calls. This budget does not cap Firebase charges. The model that passed the #21 evaluation is `gemini-3.8-flash` with `GEMINI_THINKING_LEVEL=low` and `GEMINI_TIMEOUT_MS=20000`; the commented block in `apphosting.yaml` has the full set. Production enablement was approved by the owner on 2026-10-30 (metadata-sharing rights confirmed, `GEMINI_API_KEY` stored as an App Hosting secret); the daily limit starts at 20 and setting it to 0 switches Gemini off. `GEMINI_TIMEOUT_MS` is bounded to 100–20000 ms; before #84 the code capped it at 10 seconds, so the approved 20-second setting had no effect.

After changing the Gemini settings, unfinished titles recover by themselves (see the [recovery record](open/issue-084-unsorted-recovery.md)). A new model or prompt does not reclassify titles that already have usable labels; raise `CLASSIFIER_VERSION` for a deliberate library-wide refresh. Each inference logs a `classification.outcome` line with its status, reason and attempt count, and no title or account.

Firebase App Hosting requires Blaze billing. Firestore's free quota for one eligible database is 50,000 document reads and 20,000 writes per day, shared with other app traffic. Cache, lease, catalog and budget transactions consume that quota. Hosting, build, storage and other services have separate allowances. Configure project billing budget alerts and monitor actual usage; alerts do not enforce a spending cap. See the implementation record for the recorded cost references and rollout controls.
