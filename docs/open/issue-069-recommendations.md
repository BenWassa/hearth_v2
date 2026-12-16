# Issue #69: Recommendations (Recommended for you, More like this, taste survey)

Status: all design decisions approved 2026-12-15. Build plan: `docs/open/issue-069-build-plan.md`. Step 1 (groundwork) in progress; nothing user-visible ships until the Recommended row (step 2).

Plan page (owner-only): https://claude.ai/artifact/Ht9qgpYnw9x2iqTQz9pUPN

## Owner decisions (2026-12-11, "yes to all your recommendations")
1. **Loosen the founding rule narrowly.** Hearth may show suggestions in one separate, finite row. Still no match percentages, scores, ranking language, endless rows or "because you watched".
2. **Marker:** a small round plus badge in the poster's **bottom-right** corner, only on titles **not on the shelf**. Means "not on your shelf yet", not "the app picked this". Owned titles never carry it.
3. **Placement:** one Tonight row titled **"Recommended for you"** (renamed 2026-12-12; was "Next up for you two"), directly after Coming Soon and before the thematic rows. No existing row moves.
4. **Reason line:** one short factual line under the poster ("Next in the series", "Season 2 is out"). Never "because you watched".
5. **Household-wide**, not per person.
6. **"Not for us"** (hide for good) and **"Seen it"** (counts as watched, unlocks the next film in a series) in title details.
7. **Phase 2 ("More like this" from TMDB) later**, after phase 1 has been used for a few weeks; ask before enabling.

## Phase 1 rules (stored data only, no new services)
- Sources: next film in a saga the household started; next season of a finished show once it has aired; gaps in curated collections the household began; more from directors whose films the household finished; classics in moods the household often finishes.
- Order: suggest only the next unwatched step. Sequels wait for the original. Next season only when the current season is fully watched and the next has started airing. If order is unclear, suggest nothing. Anthology sagas: any film, no implied order. Release order only (story order unknown).
- Filter: already watched, unreleased, "Not for us".
- Score: next step 5, curated gap 2, same director 2, mood classic 1 (each reason once). Show the top 6; finite.
- Nothing is written to the shared shelf until someone taps Add.

## Known gaps
- No per-person watch history (blocks per-person views; fine for household v1).
- No "Seen it" / "Not for us" storage yet (small new household-scoped field).
- Saga order is by release year only.
- `PRODUCT.md` and `DESIGN.md` must change with the feature (drafted in the docs PR).

## Data already available (audited 2026-12-11, code only)
- Watch state: `status`, `userState.markedWatchedAt` (movies), `episodeProgress` (shows), `createdAt`, `addedBy`.
- Catalog: `media.collection` (saga identity), `year`, `directors`, `genres`, `keywords`, `nextEpisodeAirDate`, season summaries.
- Classification facets (`viewing-2`): comfort, comedy, momentum, complexity, visual, attention, curated classic.
- Curated lists: Directors Essential 10 (already has a three-film Watch Next), Black Comedy Excellence chapters. Both live on `feat/curated-collections` (PR #63), not yet on `main`.
- Saga order: `byRelease` in `src/domain/media/sagaDetails.js` (release year, then input order); anthology suppression already exists.
- Not stored: per-person watch history, ratings or "loved it", "Not for us", "Seen it", TMDB recommendations (no proxy route yet).

## Build notes for later
- Phase 1 runs in the browser over the loaded shelf; zero new API calls.
- "Seen it" / "Not for us" need a small household-scoped store; keep them out of any TMDB request.
- Phase 2 adds a TMDB `recommendations` proxy route (max four seed titles, one page each, 24h cache); ask before enabling.

## Scope change (owner, 2026-12-12)
- Row title: "Recommended for you" (owner: "i prefer recommended for you").
- New: **More like this** inside each film's details ("within each movie should add a more like this section too"). Pulls TMDB related lists forward from phase 2. Proposed: TMDB `/movie/{id}/recommendations`, `/similar` as fallback, new proxy route weighted 2, 24h cache, max six, movies first.
- New: **optional taste survey** ("user ranks 8 movies of past watching ... another 8 or resume later"). Final shape: see Owner decisions 2026-12-15 (four answers, watched films only; no ordering step).
- Scoring: Amazing +1, Good +0.5, Okay 0, Bad -1; per genre/director `sum(s)/(count+4)`; members blended equally, dropping anything near either member's Bad answers.
- Proposed storage: private `users/{uid}/taste/...`; household feedback `spaces/{spaceId}/recommendation_feedback/{tmdb:movie:id}`; Firestore rules change needs owner approval before deploy.

## Owner decisions (2026-12-15, "yes to all your recommendations")
1. **Survey style:** one film per full screen, one tap each. Four square buttons in one row at the bottom, worst to best: **Bad, Okay, Good, Amazing** (one word each, no repeated first letters). Each has a simple custom face (same head, no eyebrows; eyes upset / neutral / happy / heart; mouth frown / flat / smile / open smile) in amber. No "Haven't seen it" button: the survey only asks about films already marked watched. No year or genre line. Eight per set, review screen (tap a film to change it), "Another eight", "Done for now", resumable. Locked in the dev prototype (Tonight menu > Dev tools > Taste survey (test), commit 4bc6b87).
2. **Private taste, shared row.** Each person answers their own survey; answers stay private to that person. The Recommended row blends both people equally and drops anything either person marked Bad. Replaces "household-wide" from 2026-12-11 for the survey only; "Not for us" and "Seen it" stay household-wide.
3. **More like this** switched on, films first, via TMDB related lists. The code to do so does not exist yet; ask once more before it goes live in production.
4. **"How was it?"** after Mark watched: skippable, same four answers.
5. **Survey entry point:** last tile of the Recommended row plus the menu; never a pop-up.
6. **Start building step 1** (groundwork).

Still gated (ask first): any release or deploy, Firestore rules deploy, switching on live TMDB related-list traffic.

## Build order
1. Groundwork: Not for us / Seen it storage and rules, shared watch-order eligibility, plus badge. (M)
2. Recommended for you row from stored data. (M)
3. More like this (new proxy route, client cache, details section). (M)
4. Taste survey, private profiles, blending, "How was it?". (L)
