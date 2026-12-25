const { createHash, randomUUID } = require('node:crypto');
const provider = require('./providerClient');
const gemini = require('./geminiClassifier');
const { logInfo } = require('./logger');
const { getAdminDb } = require('../../server/firebaseAdmin');
const inFlight = new Map();
const hash = (value) => createHash('sha256').update(value).digest('hex');
const fault = (status, code) =>
  Object.assign(new Error(code), { status, code });

const createClassificationService = ({
  db = getAdminDb,
  getDetails = provider.getMediaDetails,
  ai = gemini,
  now = Date.now,
  persistCatalog = true,
  log = logInfo,
} = {}) => {
  const reserveAttempt = async () => {
    const store = db();
    const day = new Date(now()).toISOString().slice(0, 10);
    const ref = store.doc(`classification_budgets/${day}`);
    const limit = gemini.dailyRequestLimit();
    return store.runTransaction(async (tx) => {
      const snapshot = await tx.get(ref);
      const count = snapshot.data()?.count || 0;
      if (count >= limit) return false;
      tx.set(ref, { count: count + 1, day });
      return true;
    });
  };
  const run = async ({ id, type, appId }) => {
    const domain = await import('../../src/domain/media/classification.mjs');
    const enrichment = await import(
      '../../src/domain/media/enrichmentState.mjs'
    );
    const store = db();
    const key = `tmdb:${type === 'show' ? 'tv' : 'movie'}:${id}`;
    const ref = store.doc(`classification_cache/${key}`);
    const owner = randomUUID();
    const policy = ai.policyKey();
    const details = await getDetails({ id, type, locale: 'en-US' });
    if (!details.ok)
      throw details.status === 404
        ? fault(404, 'IDENTITY_NOT_FOUND')
        : fault(details.status || 503, 'METADATA_UNAVAILABLE');
    if (details.data.type !== type || String(details.data.providerId) !== id)
      throw fault(400, 'IDENTITY_MISMATCH');
    const input = { ...details.data, locale: 'en-US' };
    const revision = hash(domain.classificationRevision(input));
    // The lease dedupes Gemini across instances; same-process work also shares TMDB.
    const { cached, previous, attempts, sameBasis } =
      await store.runTransaction(async (tx) => {
        const snapshot = await tx.get(ref);
        const data = snapshot.data() || {};
        const stored = data.classification;
        const sameSource = data.sourceHash === revision;
        const sameBasis = sameSource && data.policy === policy;
        const state = enrichment.getEnrichmentState(stored, key);
        // A usable answer stays valid until its evidence or classifier version
        // changes; age or a new model must not spend budget on it again. Anything
        // unfinished waits for its deadline, or for a changed policy.
        if (
          (sameSource && state.outcome === 'usable') ||
          (sameBasis &&
            state.outcome !== 'missing' &&
            (state.retryAt === null || state.retryAt > now()))
        )
          return { cached: stored };
        if (data.leaseUntil > now()) throw fault(429, 'CLASSIFICATION_PENDING');
        tx.set(ref, { owner, leaseUntil: now() + 60000 }, { merge: true });
        return {
          previous: stored,
          sameBasis,
          attempts: sameBasis ? enrichment.enrichmentAttempts(stored) : 0,
        };
      });
    let classification = cached;
    if (!classification) {
      try {
        const baseline = domain.classifyMedia(input);
        const aiResult = await ai.infer({
          input: domain.normalizeClassificationInput(input),
          reserveAttempt,
        });
        const { status, reason } = aiResult;
        classification = enrichment.retainInferredFacets(
          status === 'complete'
            ? domain.blendClassification(baseline, aiResult.attributes, {
                model: aiResult.model,
                promptVersion: aiResult.promptVersion,
                inferencePolicyVersion: aiResult.inferencePolicyVersion,
              })
            : baseline,
          previous,
          { preferPrevious: sameBasis },
        );
        classification = {
          ...classification,
          pipelineVersion: domain.CLASSIFIER_VERSION,
          enrichmentStatus: status,
          ...(reason ? { enrichmentReason: reason } : {}),
          classifiedAt: now(),
          ...enrichment.planEnrichmentRetry({
            status,
            attributes: classification.attributes,
            attempts,
            now: now(),
          }),
        };
        await store.runTransaction(async (tx) => {
          const current = await tx.get(ref);
          if (current.data()?.owner !== owner) throw fault(409, 'LEASE_LOST');
          tx.set(ref, {
            classification,
            sourceHash: revision,
            policy,
            owner: null,
            leaseUntil: 0,
          });
        });
        // Counts only: never a title, identity, account or model output.
        log('classification.outcome', {
          status,
          reason,
          outcome: enrichment.getEnrichmentState(classification, key).outcome,
          attempts: classification.enrichmentAttempts,
        });
      } catch (error) {
        await store
          .runTransaction(async (tx) => {
            const current = await tx.get(ref);
            if (current.data()?.owner === owner)
              tx.set(ref, { leaseUntil: 0, owner: null }, { merge: true });
          })
          .catch(() => {});
        throw error;
      }
    }
    // Demo classification shares only the public cache and request budget.
    if (!persistCatalog) return classification;

    // Update only generated facets on matching existing catalog records. Never
    // touch a household's tags, note, progress or activity timestamp.
    for (const mediaId of [key, `tmdb:${id}`]) {
      const catalog = store.doc(`artifacts/${appId}/media_catalog/${mediaId}`);
      await store.runTransaction(async (tx) => {
        const snapshot = await tx.get(catalog);
        const data = snapshot.data();
        if (
          !data ||
          data.source?.provider !== 'tmdb' ||
          String(data.source?.providerId) !== id ||
          (data.media?.type || data.type) !== type
        )
          return;
        if (
          data.media?.classification?.sourceRevision ===
            classification.sourceRevision &&
          data.media?.classification?.pipelineVersion ===
            classification.pipelineVersion &&
          data.media?.classification?.classifiedAt ===
            classification.classifiedAt
        )
          return;
        if (
          data.media?.classification?.classifiedAt > classification.classifiedAt
        )
          return;
        tx.update(catalog, { 'media.classification': classification });
      });
    }
    return classification;
  };
  return {
    classify: (args) => {
      const key = `${persistCatalog ? 'catalog' : 'demo'}:${args.appId}:${
        args.type
      }:${args.id}`;
      if (inFlight.has(key)) return inFlight.get(key);
      const promise = run(args).finally(() => inFlight.delete(key));
      inFlight.set(key, promise);
      return promise;
    },
    reserveAttempt,
  };
};
module.exports = { createClassificationService };
