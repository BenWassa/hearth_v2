# Hearth Technical Overview

## 1. System Architecture

Hearth is a single repository with:

- Frontend: React + Vite (`src/`)
- API routes: Node handlers for App Hosting (`api/`)
- Runtime entrypoint: Express-style app hosting server (`server/index.js`)
- Persistence: Firebase Auth + Firestore

At runtime, the UI calls `/api/*` for search/details/refresh and stores normalized watchlist data in Firestore.

## 2. Frontend Structure

- `src/App.js`: top-level view switching and app shell
- `src/app/useAppState.js`: orchestration layer for auth, watchlist CRUD, metadata refresh/repair, decisions
- `src/views/`: product surfaces (`TonightView`, `ShelfView`, `AddView`, `DecisionView`, `ImportModal`)
- `src/components/`: reusable UI + modal/card components
- `src/domain/`: data/schema/adapters/import logic (pure logic)
- `src/services/`: Firebase and media API clients

## 3. Backend/API Structure

- `api/search.js`: TMDB search proxy + normalization
- `api/media/[provider]/[id].js`: media details endpoint
- `api/media/refresh.js`: metadata refresh + season/episode hydration
- `api/media/[provider]/[id]/seasons.js`: season summaries
- `api/media/[provider]/[id]/season/[seasonNumber].js`: episode list for season
- `api/_lib/providerClient.js`: TMDB request logic (auth, retry/error mapping, appended responses)
- `api/_lib/mappers/*.js`: payload normalization (search/media/season/episode)

## 4. Data Model (Watchlist v2)

Primary shape is schema v2 with split concerns:

- `source`: provider identity + freshness metadata
- `media`: canonical descriptive metadata (title, runtime, genres, cast, artwork, logo)
- `showData`: seasons + episode structure
- `userState`: status/vibe/energy/note/episodeProgress

Compatibility adapters flatten v2 into UI-friendly fields (e.g. `poster`, `backdrop`, `logo`, `episodeProgress`) in `src/domain/media/adapters.js`.

## 5. Tonight Surface

`TonightView` currently includes:

- Cinematic header with centered Hearth mark
- Hero carousel (auto-advance) using backdrop + bottom-left logo overlay + progress dots
- Horizontal rails:
  - Currently Watching
  - Movies (full unwatched list)
  - TV Shows (full unwatched list)
- Rail rewind behavior on Movies/TV Shows
- Loading skeleton placeholders for hero + rails

## 6. Progress Tracking

Show progress is keyed by episode identifiers and normalized fallback keys:

- explicit IDs (`id`, `episodeId`, `tmdb_id`, `tmdbId`)
- fallback key format (`s{season}e{episode}`)

Shared logic in `src/components/ItemDetailsModal/utils/showProgress.js` is used by both modal flow and card progress rendering to avoid key drift.

## 7. Metadata Audit + Repair

Audit (`useAppState` + `MetadataAuditModal`) reports gaps for:

- source
- poster
- backdrop
- logo
- runtime/year/genres/actors/director
- movie and show descriptions
- descriptions for aired or undated episodes (future episodes are excluded)
- show season metadata

Repair flow:

1. Select every title in the library, not only titles with known audit gaps.
2. Resolve provider identity via search when it is missing.
3. Refresh each title from `/api/media/refresh`, including titles that
   currently pass the gap audit, so newly available provider metadata is captured.
4. Persist normalized updates without mutating user episode progress intent.
5. Retry rate-limited and transient refresh failures with bounded backoff, then
   report transport failures separately from metadata the provider still lacks.

Rate-limit safeguards:

- Browser requests are paced at least 750 ms apart during a full refresh.
- Known provider IDs are refreshed directly; alternate-title searches are only
  attempted when provider identity had to be recovered.
- TMDB 429 responses are retried server-side using `Retry-After` when available.
- TV season requests run with concurrency 2, and a failed season aborts the
  refresh instead of overwriting stored episode metadata with a partial result.
- Manual and background audits emit a structured `[metadata-audit] Summary`
  plus gap tables in the browser console.

Repeatable full-library refresh:

1. Run the app in a development context and open **Dev tools → Audit metadata**.
2. Select **Refresh all metadata**. The operation is safe to repeat: it refreshes
   provider-owned catalog fields while preserving status, notes, vibe, energy,
   and episode progress.
3. Reopen the audit after completion to review any fields TMDB still does not
   provide. Transport failures can be retried by running the action again.

## 8. Logo/Clearlogo Pipeline

TMDB details calls include appended `images` and language filters.

`mediaMapper` extracts `logoUrl` from `images.logos`:

- prioritize English (`iso_639_1 === 'en'`)
- fallback to first valid logo
- null if unavailable

Logo is persisted into canonical `logo` field and consumed in Tonight hero.

## 9. Testing Strategy

- API route tests: `npm run test:api` (`api/__tests__/*.test.js`)
- Frontend/component tests: `npm run test:unit` (Vitest + jsdom)
- Key targeted areas:
  - media mapper and request params
  - show progress utilities
  - space identity and deterministic IDs (`src/services/firebase/spaces.test.js`)
  - tonight hero/rail behavior

## 10. Deployment Shape

Target: Firebase App Hosting

- `npm run build` outputs static assets to `build/`
- `server/index.js` hosts static app and API routes
- `apphosting.yaml` / `apphosting.production.yaml` define runtime config

## 11. Key Operational Notes

- Do not store binary poster/backdrop assets in repo for runtime; use absolute URLs.
- Keep watchlist writes going through schema/adapters to preserve v2 consistency.
- For metadata changes, validate both:
  - API normalization tests
  - UI regressions in Tonight and ItemDetails modal

## World-first Collections

Tonight derives deduplicated feature rollups, applies the pure editorial/default classifier and displays every represented World in a grid under the hero, plus a finite, non-looping Collections rail of all eligible sagas above The Classics. `collectionCatalog.js` separates recognized saga defaults from `collectionWorlds.js` primary affiliation. World details separate child sagas, standalone features, shorts and TV; membership metadata is preserved when a card is hidden. Visit order and navigation state survive nested details.

The shared household-preference backend (`collection_preferences/{provider:collectionId}`, `useCollectionPreferences`, its Firestore rules and emulator tests) is dormant: no UI uses it and the app opens no listener for it, so Collections never waits on preferences. Source rules were never deployed.

Activity uses explicit manual addition origin and transactional movie watch timestamps, never metadata/import freshness. Unknown historical dates remain unknown. Tonight has no provider-count fan-out. On-demand collection details hydrate at concurrency three, distinguish unknown provider format from verified features, and never fall back from a missing movie to an unrelated TV ID. See [Collections](COLLECTIONS_REDESIGN.md) for policy, validation and release prerequisites.

## Classification

TMDB detail requests append keywords; normalized public facts feed the deterministic independent-facet classifier. Add saves without waiting for optional Gemini inference. The active browser backfills unfinished titles in batches of up to 10 through authenticated `/api/media/classify-batch`. Closing the app pauses pending work until a later session. The server validates, caches and deduplicates inference, with leases and a shared daily model-attempt budget.

`src/domain/media/enrichmentState.mjs` decides whether a stored classification is finished. The server cache and the browser queue both use it, so the catalog record sets retry deadlines on every device; browser markers only space out requests. Usable labels are never inferred again unless their public evidence or the classifier version changes, and failed attempts never erase them. Failed requests retry after 15 minutes, three times, then after a 6-hour cooldown without a reload. See the [recovery record](open/issue-084-unsorted-recovery.md) for every state and deadline.

Generated facets live in the shared catalog; historical/manual tags and facet-only admin overrides retain precedence. Shelf auto-groups from effective classification. Tonight allocation consumes those facets without changing them. Operational console logs are behind `hearth:debug`.

`node scripts/auditClassification.cjs` is a read-only report of unfinished catalog titles, with the reason and next retry for each; add `--id=603 --type=movie` for one title.

Maintainers can preview a correction with `node scripts/correctClassification.cjs --id=603 --type=movie --facet=comfort --value=unknown --reason="Editorial review"`. Dry-run is the default and does not open Firestore. The owner decides who may use `--apply`; authorized application conditionally updates only the named facet override and audit fields on matching existing catalog records. See the [implementation record](open/issue-020-implementation-record.md) for rollout gates and the correction workflow.
