import {
  CLASSIFIER_VERSION,
  FACETS,
  LEVELS,
  normalizeClassificationInput,
  scoreThemes,
} from './classification.mjs';

// Shared by the server cache and the browser queue, so the two never disagree
// about whether a stored classification is finished.
export const MAX_ENRICHMENT_ATTEMPTS = 3;
export const ENRICHMENT_RETRY_MS = 24 * 60 * 60 * 1000;
export const LONG_ENRICHMENT_RETRY_MS = 7 * ENRICHMENT_RETRY_MS;

const VIBE_FACETS = [
  'comfort',
  'comedyFirst',
  'plotMomentum',
  'narrativeComplexity',
  'visualDistinctiveness',
];
const UNAVAILABLE = ['disabled', 'configuration'];
const isTime = (value) => typeof value === 'number' && Number.isFinite(value);
const isUnknown = (facet) => !facet?.value || facet.value === 'unknown';

// Shelf dimensions that lack evidence. Facets that are all known but point to
// no strong theme are an honest answer, not a gap that another attempt can fill.
export const missingShelfEvidence = (attributes) => {
  const missing = [];
  const hasTheme = Object.values(scoreThemes(attributes)).some((n) => n > 0);
  if (!hasTheme && VIBE_FACETS.some((name) => isUnknown(attributes[name])))
    missing.push('vibe');
  if (isUnknown(attributes.attentionDemand)) missing.push('energy');
  return missing;
};

const isCurrent = (classification, key) =>
  classification?.version === CLASSIFIER_VERSION &&
  classification.pipelineVersion === CLASSIFIER_VERSION &&
  classification.key === key &&
  Boolean(classification.enrichmentStatus) &&
  FACETS.every((name) =>
    LEVELS.includes(classification.attributes?.[name]?.value),
  );

// Records from before attempts were counted hold one finished inference.
export const enrichmentAttempts = (classification) =>
  classification?.enrichmentAttempts ??
  (classification?.enrichmentStatus === 'complete' ? 1 : 0);

// usable: finished. missing: never classified for this identity and version.
// deferred: quota, budget, timeout, upstream or invalid output. unavailable:
// Gemini was off or misconfigured. insufficient: a valid answer without enough
// evidence. exhausted: insufficient after every allowed attempt.
export const getEnrichmentState = (classification, key) => {
  if (!isCurrent(classification, key))
    return { outcome: 'missing', retryAt: 0, missing: [] };
  const { enrichmentStatus: status, retryAfter } = classification;
  const missing = missingShelfEvidence(classification.attributes);
  const retryAt = isTime(retryAfter)
    ? retryAfter
    : (classification.classifiedAt || 0) + ENRICHMENT_RETRY_MS;
  if (status !== 'complete')
    return {
      outcome: UNAVAILABLE.includes(status) ? 'unavailable' : 'deferred',
      retryAt,
      missing,
    };
  if (!missing.length) return { outcome: 'usable', retryAt: null, missing };
  return enrichmentAttempts(classification) >= MAX_ENRICHMENT_ATTEMPTS
    ? { outcome: 'exhausted', retryAt: null, missing }
    : { outcome: 'insufficient', retryAt, missing };
};

// Attempts count only answers that did not help (insufficient or invalid), so
// an outage or an empty budget never uses up a title's recovery attempts.
export const planEnrichmentRetry = ({
  status,
  attributes,
  attempts = 0,
  now,
}) => {
  const complete = status === 'complete';
  if (complete && !missingShelfEvidence(attributes).length)
    return { enrichmentAttempts: attempts + 1, retryAfter: null };
  if (!complete && status !== 'invalid')
    return {
      enrichmentAttempts: attempts,
      retryAfter: now + ENRICHMENT_RETRY_MS,
    };
  const used = attempts + 1;
  return {
    enrichmentAttempts: used,
    retryAfter:
      complete && used >= MAX_ENRICHMENT_ATTEMPTS
        ? null
        : now + (used === 1 ? ENRICHMENT_RETRY_MS : LONG_ENRICHMENT_RETRY_MS),
  };
};

// A failed or vaguer attempt must not erase labels Gemini already supplied.
// Current public keyword evidence still wins over them. preferPrevious keeps
// labels stable while a retry on the same evidence fills only the gaps.
export const retainInferredFacets = (
  next,
  previous,
  { preferPrevious = false } = {},
) => {
  if (previous?.version !== next.version || previous.key !== next.key)
    return next;
  let retained = false;
  const attributes = Object.fromEntries(
    FACETS.map((name) => {
      const current = next.attributes[name];
      const old = previous.attributes?.[name];
      if (
        old?.method !== 'gemini' ||
        isUnknown(old) ||
        (!isUnknown(current) &&
          (current.method !== 'gemini' || !preferPrevious))
      )
        return [name, current];
      retained = true;
      return [name, old];
    }),
  );
  if (!retained) return next;
  const provenance = Object.fromEntries(
    ['model', 'promptVersion', 'inferencePolicyVersion']
      .map((name) => [name, next[name] ?? previous[name]])
      .filter(([, value]) => value !== undefined),
  );
  return { ...next, ...provenance, method: 'hybrid', attributes };
};

// True only when catalog facts were refreshed after classification and differ
// from the facts it used. Older catalog copies are often merely incomplete.
export const hasNewerEvidence = (item, classification) => {
  if (!(item.source?.fetchedAt > classification.classifiedAt)) return false;
  let used;
  try {
    used = JSON.parse(classification.sourceRevision);
  } catch {
    return false;
  }
  const current = normalizeClassificationInput(item);
  return ['title', 'year', 'genres', 'keywords'].some(
    (name) =>
      current[name].length > 0 &&
      JSON.stringify(current[name]) !== JSON.stringify(used?.[name]),
  );
};
