# Issue #69 build plan: Recommendations

> **For agentic workers:** use superpowers:executing-plans or subagent-driven-development, task by task. Checkbox steps.

**Goal:** Ship a finite "Recommended for you" row, a "More like this" section in film details, and an optional taste survey, all visibly apart from the shelf.

**Architecture:** Pure domain modules (eligibility, scoring) over the already-loaded shelf; household feedback in one small Firestore collection modelled on `collection_preferences`; private taste under the user; TMDB related lists behind one new proxy route with a cache. Each step ships dark (no visible change) until step 2 mounts the row.

**Tech stack:** React 18, Vite, Vitest, Firebase Firestore, Tailwind; existing TMDB proxy (`api/`, `server/app.js`).

**Spec:** `docs/open/issue-069-recommendations.md` (decisions 2026-12-11, 2026-12-12, 2026-12-15).

## Global constraints
- Owner-approved copy only: row "Recommended for you"; reason lines like "Next in the series", "Season 2 is out"; buttons "Not for us", "Seen it"; survey answers Bad, Okay, Good, Amazing. No "because you watched", scores or percentages.
- Plus badge: 24px, bottom-right, only on titles not on the shelf, accessible name "Not on your shelf".
- Dark only, stone/amber, 44px touch targets, no em dashes in copy.
- Never write to the shared shelf until someone taps Add. Never send household or taste data to TMDB.
- Firestore rules are edited in the repo but NOT deployed without owner approval. No release, deploy or live TMDB traffic without owner approval.
- No visible change to existing screens in step 1.

## Review focus
- A sequel whose original is not on the shelf must still wait for it (off-shelf predecessor).
- An unreleased film or season must never be suggested.
- "Seen it" on the original unlocks the sequel; "Not for us" on the original does not.
- Anthology sagas (in `COLLECTION_CATALOG`) have no implied order.
- Unclear or missing release years mean "suggest nothing", never a guess.
- Feedback keys must be canonical `tmdb:movie:<id>` and rejected otherwise (rules and client).

## Step 1: Groundwork (no visible change)

### Task 1: Household feedback store
**Files:** Create `src/services/firebase/recommendationFeedback.js` and `.test.js`; modify `firestore.rules`.
**Interfaces (produces):** `isFeedbackKey(key)`; `subscribeRecommendationFeedback({db, appId, spaceId, onNext, onError})` giving `{ [key]: 'not_for_us' | 'seen' }`; `saveRecommendationFeedback({db, appId, spaceId, key, state})` where `state` is `'not_for_us' | 'seen' | null` (null deletes).
- [ ] Write failing tests mirroring `collectionPreferences.test.js` (valid and invalid keys, state validation, null deletes, snapshot mapping ignores malformed docs).
- [ ] Implement the service on `artifacts/{appId}/spaces/{spaceId}/recommendation_feedback/{key}` with `{ state, updatedAt: serverTimestamp() }`.
- [ ] Add a rules block like `collection_preferences` (member and trusted user only, exact keys `state`, `updatedAt`, `state in ['not_for_us','seen']`, key regex `^tmdb:movie:[0-9]{1,10}$` for now). Not deployed.
- [ ] Check with `npx vitest run src/services/firebase` and, if the emulator is available, a rules check; otherwise say it was not run.
- [ ] Commit.

### Task 2: Watch-order eligibility
**Files:** Create `src/domain/media/watchOrder.js` and `.test.js`.
**Interfaces (produces):**
- `getNextSagaStep({ parts, watchedKeys, feedback, now })` where `parts` is the saga's films (shelf plus provider) with `key`, `year`, `releaseDate`; returns the one film to suggest or `null`.
- `getNextSeason({ show, now })` returns the next season only when the current one is fully watched and the next has aired, else `null`.
- `isSuggestible({ key, feedback })` false for `not_for_us`.
**Rules:** release order; the first unwatched part is the only candidate; "Seen it" counts as watched; "Not for us" on a part removes it but does not block later parts; unknown years return `null`; anthology identities return `null`.
- [ ] Write failing tests for every line in Review focus above.
- [ ] Implement; reuse `byRelease`-style ordering from `sagaDetails.js` (export it rather than copy).
- [ ] Run vitest, lint, commit.

### Task 3: Plus badge
**Files:** Create `src/components/recommendations/PlusBadge.jsx` and `.test.jsx`.
**Interfaces:** `<PlusBadge />` positions itself bottom-right inside a relatively positioned poster; has `role="img"` and `aria-label="Not on your shelf"`.
- [ ] Test the label and position classes; implement; not mounted anywhere yet; commit.

### Task 4: Verify and report
- [ ] Full `vitest`, `eslint --max-warnings=0`, `prettier --check`, `vite build`. Confirm no existing screen changed (`git diff --stat` touches only new files, `firestore.rules`, and the one export in `sagaDetails.js`).

## Step 2: Recommended for you row
Detailed tasks written when step 1 lands. Scope: `getRecommendations(items, feedback, now)` combining saga steps, next seasons, curated-collection gaps, same-director and mood classics (score 5/2/2/1, top six, reasons once); a Tonight rail after Coming Soon; "Not for us" / "Seen it" in details of suggested titles; Add from the row. Owner reviews in the dev build before release.

## Step 3: More like this
Scope: proxy route `GET /api/media/tmdb/{id}/related` (rate-limit weight 2, 24h cache, in-flight de-duplication, six results, `/recommendations` then `/similar`); client fetch with cache; section in film details with the plus badge and the same rules. Live traffic needs owner approval.

## Step 4: Taste survey and private profiles
Scope: promote the dev survey (`src/components/tasteSurvey`) to a real feature: answers in `users/{uid}/taste/...` (rules, owner approval before deploy), per-genre `sum(s)/(count+4)` with Amazing +1, Good +0.5, Okay 0, Bad -1, members blended equally and Bad dropped, skippable "How was it?" sheet after Mark watched, entry from the last row tile and the menu.
