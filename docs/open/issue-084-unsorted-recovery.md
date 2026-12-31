# Issue #84: recovering titles left in Unsorted

Status: implemented and tested locally. Production evidence for the reported titles is still needed (see the end).

Issue: https://github.com/BenWassa/hearth_v2/issues/84
Builds on [#20](issue-020-implementation-record.md) and [#21](issue-021-gemini-pilot-quality.md).

## What could strand a title

1. **Hidden by the browser queue.** A stored rules-only or vague result with no retry time counted as finished, and a local marker could hide it for 30 days.
2. **Sorted titles could lose their labels.** Every result expired after 30 days, so the whole library was inferred again. When the daily budget (20) ran out during that refresh, the rules-only fallback overwrote good Gemini labels and the title went back to Unsorted.
3. **The 20-second timeout never applied.** Production sets `GEMINI_TIMEOUT_MS=20000`, but the code capped it at 10 seconds.
4. **Long sessions gave up.** After three failures, or one missing-route response, nothing was tried again until a reload.
5. **Two records for one title.** Only the first was checked, so an unfinished second copy was skipped.

Which of these affected the reported films is unconfirmed.

## States and deadlines

`src/domain/media/enrichmentState.mjs` is the single source of truth for the server and the browser.

| State          | Meaning                                                    | Next attempt                                                             |
| -------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------ |
| `usable`       | Enough evidence for Vibe and Energy                        | None, unless newer catalog facts differ or the classifier version changes |
| `missing`      | Never classified for this identity and version             | Now                                                                      |
| `deferred`     | Quota, budget, timeout, upstream or invalid output         | 24 hours; repeated invalid output backs off to 7 days                    |
| `unavailable`  | Gemini was disabled or misconfigured                       | 24 hours; one title tests the backend, then the rest follow              |
| `insufficient` | Valid answer, but Vibe or Energy lacks evidence            | 24 hours, then 7 days                                                    |
| `exhausted`    | Still insufficient after 3 attempts; honestly Unsorted     | Weekly check that infers only if evidence or Gemini policy changed       |

- Deadlines are stored with the classification, so they hold across devices and restarts. Browser markers can only delay a request.
- Outages and an empty budget use no recovery attempts.
- A title whose facets are all known but fit no Vibe is a finished answer, not a gap.
- Titles already sorted by personal tags or maintainer overrides are not retried for insufficient evidence.
- Titles with nothing usable go first in each batch.
- Existing Gemini labels survive failed or vaguer attempts. Tags, notes, progress, overrides and activity dates are not touched.
- Existing records need no migration. Recovery still spends the shared daily budget, so a large backlog can take several days.

## Diagnostics

- Browser console: `[classification-backfill] status` lists counts per state, titles without a usable identity, and failures split into transport, provider, identity and persistence.
- Server log: `classification.outcome` with status, safe reason, state and attempt count.
- Catalog: `node scripts/auditClassification.cjs` (read-only, needs Firebase Admin credentials) lists each unfinished title with its reason and next retry. Add `--id=<tmdb id> --type=movie|show` for one title.

## Still needed

Run the audit against production before and after release, and record the reported titles' states here. Close the issue once those titles have recovered or show as `exhausted`.
