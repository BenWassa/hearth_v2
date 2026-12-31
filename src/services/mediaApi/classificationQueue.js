import {
  canonicalMediaKey,
  classificationRevision,
  CLASSIFIER_VERSION,
} from '../../domain/media/classification.mjs';
import {
  getEnrichmentState,
  hasNewerEvidence,
} from '../../domain/media/enrichmentState.mjs';
import {
  FALLBACK_SHELF_GROUP,
  getEffectiveShelfEnergy,
  getEffectiveShelfVibe,
} from '../../domain/media/shelfGroups.js';

const MINUTE = 60000;
const DAY = 24 * 60 * MINUTE;
const FAILURE_RETRY_MS = 15 * MINUTE;
const MAX_QUICK_ATTEMPTS = 3;
const COOLDOWN_MS = 6 * 60 * MINUTE;
const RECHECK_MS = 7 * DAY;
const IDENTITY_FAILURES = ['IDENTITY_MISMATCH', 'IDENTITY_NOT_FOUND'];
// Titles with nothing usable come first; refreshes wait their turn.
const PRIORITY = [
  'missing',
  'deferred',
  'unavailable',
  'insufficient',
  'exhausted',
  'stale',
];

export const requestClassification = async ({ id, type, token, signal }) => {
  const response = await fetch('/api/media/classify', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ id, type }),
  });
  const payload = await response.json();
  if (!response.ok || !payload.ok)
    throw new Error('Classification unavailable');
  return payload.data;
};

export const requestClassificationBatch = async ({
  items,
  token,
  signal,
  demo = false,
}) => {
  const response = await fetch(
    demo ? '/api/media/classify-demo' : '/api/media/classify-batch',
    {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        items: items.map(({ id, type }) => ({ id, type })),
      }),
    },
  );
  // Check status before parsing: a missing Express route returns HTML.
  if (!response.ok) {
    const error = new Error('Classification unavailable');
    error.status = response.status;
    throw error;
  }
  const payload = await response.json();
  if (!payload.ok) throw new Error('Classification unavailable');
  return payload.data;
};

const isGrouped = (item) =>
  getEffectiveShelfVibe(item) !== FALLBACK_SHELF_GROUP &&
  getEffectiveShelfEnergy(item) !== FALLBACK_SHELF_GROUP;

// The stored classification is the durable pending queue: it decides what is
// unfinished and when it may be retried, on every device. Local storage holds
// canonical IDs, revisions and retry times, and can only delay a request.
export const startClassificationBackfill = ({
  getItems,
  scope = 'default',
  getToken,
  onResult,
  onBatchResult = () => {},
  onProgress = () => {},
  onDiagnostics = () => {},
  request = requestClassificationBatch,
  storage = globalThis.localStorage,
  now = Date.now,
  schedule = setTimeout,
  cancel = clearTimeout,
}) => {
  let stopped = false;
  let timer;
  const controller = new AbortController();
  const attempted = new Map();
  const sessionState = new Map();
  const failures = { transport: 0, provider: 0, identity: 0, persistence: 0 };
  const probeKey = `hearth:classification:${scope}:probe`;
  // Unknown until one rules-only title shows whether Gemini is back on.
  let enrichmentOn = false;
  let processed = 0;
  let failed = 0;
  let lastProgress;
  let lastDiagnostics;
  const markerKey = (key) => `hearth:classification:${scope}:${key}`;
  const read = (key) => {
    if (sessionState.has(key)) return sessionState.get(key);
    try {
      return JSON.parse(storage?.getItem(key) || '{}') || {};
    } catch {
      return {};
    }
  };
  const save = (key, value) => {
    sessionState.set(key, value);
    try {
      storage?.setItem(key, JSON.stringify(value));
    } catch {
      /* Private mode: work still completes in this session. */
    }
  };
  const inspect = (item, key) => {
    const c = item.media?.classification;
    const state = getEnrichmentState(c, key);
    let { outcome } = state;
    let dueAt = state.retryAt;
    if (outcome === 'usable' && hasNewerEvidence(item, c)) {
      outcome = 'stale';
      dueAt = 0;
    } else if (outcome === 'exhausted')
      // The server spends no inference here unless evidence or policy changed.
      dueAt = c.classifiedAt + RECHECK_MS;
    // Personal tags and admin overrides can already fill the missing group.
    if (
      ['insufficient', 'exhausted'].includes(state.outcome) &&
      isGrouped(item)
    )
      outcome = 'usable';
    if (outcome === 'usable')
      return { item, key, outcome, dueAt: Infinity, pending: false };
    const reopened = outcome === 'unavailable' && enrichmentOn;
    if (reopened) dueAt = 0;

    const marker = read(markerKey(key));
    let waiting = false;
    if (
      marker.version === CLASSIFIER_VERSION &&
      marker.signature === classificationRevision(item) &&
      // Older markers could hide unfinished titles for 30 days.
      (!marker.completed || (marker.checkedAt && !reopened))
    ) {
      // The stored record owns the real deadline, so a finished request only
      // spaces out repeats when that record is absent or already overdue.
      const until =
        marker.completed && !['exhausted', 'stale'].includes(outcome)
          ? Math.min(marker.retryAt, marker.checkedAt + COOLDOWN_MS)
          : marker.retryAt;
      waiting = marker.completed && until > now();
      dueAt = Math.max(dueAt, until);
    }
    return {
      item,
      key,
      outcome,
      dueAt,
      pending: outcome !== 'exhausted' && !waiting,
    };
  };
  const inspectAll = () => {
    const unique = new Map();
    let invalidIdentity = 0;
    for (const item of getItems()) {
      const key = canonicalMediaKey(item);
      if (!key) {
        invalidIdentity += 1;
        continue;
      }
      const entry = inspect(item, key);
      // Two records can share an identity; the unfinished one needs the work.
      if (!unique.has(key) || entry.dueAt < unique.get(key).dueAt)
        unique.set(key, entry);
    }
    return { entries: [...unique.values()], invalidIdentity };
  };
  const report = ({ idle = false } = {}) => {
    const { entries, invalidIdentity } = inspectAll();
    const progress = {
      processed,
      failed,
      pending: entries.filter((entry) => entry.pending).length,
    };
    if (JSON.stringify(progress) !== lastProgress) {
      lastProgress = JSON.stringify(progress);
      onProgress(progress);
    }
    if (!idle) return;
    const diagnostics = {
      usable: 0,
      ...Object.fromEntries(PRIORITY.map((outcome) => [outcome, 0])),
      invalidIdentity,
      failures: { ...failures },
    };
    entries.forEach(({ outcome }) => {
      diagnostics[outcome] += 1;
    });
    if (JSON.stringify(diagnostics) !== lastDiagnostics) {
      lastDiagnostics = JSON.stringify(diagnostics);
      onDiagnostics(diagnostics);
    }
  };
  // Three quick attempts, then a cooldown that needs no reload.
  const isCoolingDown = (key) => {
    const attempts = attempted.get(key);
    if (!attempts || attempts.count < MAX_QUICK_ATTEMPTS) return false;
    if (now() - attempts.last < COOLDOWN_MS) return true;
    attempted.delete(key);
    return false;
  };
  const selectBatch = () => {
    const due = inspectAll()
      .entries.filter(({ key, dueAt }) => dueAt <= now() && !isCoolingDown(key))
      .sort(
        (a, b) => PRIORITY.indexOf(a.outcome) - PRIORITY.indexOf(b.outcome),
      );
    if (enrichmentOn) return due.slice(0, 10);
    // While Gemini may be off, one title tests it for the whole library.
    const mayProbe = !(read(probeKey).retryAt > now());
    let probes = 0;
    return due
      .filter(
        ({ outcome }) =>
          outcome !== 'unavailable' || (mayProbe && ++probes === 1),
      )
      .slice(0, 10);
  };
  const noteAvailability = (batch, outcomes) => {
    if ([...outcomes.values()].includes('unavailable')) {
      enrichmentOn = false;
      save(probeKey, { retryAt: now() + DAY });
      return;
    }
    const probe = batch.find(({ outcome }) => outcome === 'unavailable');
    if (!probe) return;
    enrichmentOn = outcomes.has(probe.key);
    save(probeKey, { retryAt: enrichmentOn ? 0 : now() + FAILURE_RETRY_MS });
  };
  const tick = async () => {
    if (stopped) return;
    const batch = selectBatch();
    if (!batch.length) {
      report({ idle: true });
      timer = schedule(tick, 30000);
      return;
    }
    batch.forEach(({ key }) => {
      const count = (attempted.get(key)?.count || 0) + 1;
      attempted.set(key, { count, last: now() });
    });
    let results;
    let transportFailed = false;
    try {
      const token = await getToken();
      if (stopped) return;
      results = await request({
        items: batch.map(({ item }) => ({
          id: String(item.source?.providerId || item.providerId),
          type: item.media?.type || item.type,
        })),
        token,
        signal: controller.signal,
      });
      if (!Array.isArray(results)) results = [];
    } catch (error) {
      if (stopped) return;
      // A missing route affects the entire queue, not individual titles. Pause
      // everything until the backend has had time to be updated or restarted.
      if (error.status === 404 || error.status === 405) {
        batch.forEach(({ key }) => attempted.delete(key));
        report({ idle: true });
        timer = schedule(tick, COOLDOWN_MS);
        return;
      }
      transportFailed = true;
      results = [];
    }
    if (stopped) return;
    const completed = [];
    const outcomes = new Map();
    let next = 0;
    await Promise.all(
      Array.from({ length: Math.min(3, batch.length) }, async () => {
        while (!stopped && next < batch.length) {
          const { item, key } = batch[next++];
          const signature = classificationRevision(item);
          let failure = transportFailed ? 'transport' : 'provider';
          try {
            const entry = results.find(
              (entry) =>
                entry.id ===
                  String(item.source?.providerId || item.providerId) &&
                entry.type === (item.media?.type || item.type),
            );
            const result = entry?.data;
            if (IDENTITY_FAILURES.includes(entry?.code)) failure = 'identity';
            if (
              !entry?.ok ||
              result?.version !== CLASSIFIER_VERSION ||
              result.key !== key
            )
              throw new Error('Classification unavailable');
            const { outcome, retryAt } = getEnrichmentState(result, key);
            outcomes.set(key, outcome);
            failure = 'persistence';
            const persisted = await onResult(item, result);
            if (stopped) return;
            // No catalog record to update: shown now, checked again later.
            if (persisted === false) failures.persistence += 1;
            save(markerKey(key), {
              version: CLASSIFIER_VERSION,
              signature,
              completed: true,
              checkedAt: now(),
              retryAt: Math.max(
                retryAt ?? now() + RECHECK_MS,
                now() + FAILURE_RETRY_MS,
              ),
            });
            completed.push({ item, classification: result });
            processed += 1;
          } catch {
            if (stopped) return;
            failed += 1;
            failures[failure] += 1;
            save(markerKey(key), {
              version: CLASSIFIER_VERSION,
              signature,
              completed: false,
              retryAt:
                now() + (failure === 'identity' ? DAY : FAILURE_RETRY_MS),
            });
          }
        }
      }),
    );
    if (stopped) return;
    noteAvailability(batch, outcomes);
    if (completed.length) await onBatchResult(completed);
    if (stopped) return;
    report();
    timer = schedule(tick, 1200);
  };
  timer = schedule(tick, 1000);
  return () => {
    stopped = true;
    controller.abort();
    cancel(timer);
  };
};
