// Read-only classification report: why is a title still Unsorted, and when can
// it be retried? Reads public catalog metadata only, never household records.
async function runAudit({
  argv = process.argv.slice(2),
  appId: defaultAppId = process.env.APP_ID || 'hearth-default',
  getDb = () => {
    const {
      initializeFirebaseAdmin,
      getAdminDb,
    } = require('../server/firebaseAdmin');
    initializeFirebaseAdmin();
    return getAdminDb();
  },
  now = Date.now,
  log = console.log,
} = {}) {
  const arg = (name) =>
    argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const { canonicalMediaKey, getEffectiveClassification } = await import(
    '../src/domain/media/classification.mjs'
  );
  const { enrichmentAttempts, getEnrichmentState, missingShelfEvidence } =
    await import('../src/domain/media/enrichmentState.mjs');
  const id = arg('id');
  const type = arg('type');
  if (
    (id || type) &&
    (!/^[1-9]\d{0,9}$/.test(id || '') || !['movie', 'show'].includes(type))
  )
    throw new Error('Supply --id and --type=movie|show together, or neither.');
  const appId = arg('app') || defaultAppId;
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(appId)) throw new Error('Invalid app id');
  const wanted = id && `tmdb:${type === 'show' ? 'tv' : 'movie'}:${id}`;

  const snapshot = await getDb()
    .collection(`artifacts/${appId}/media_catalog`)
    .get();
  const counts = {};
  const titles = [];
  for (const doc of snapshot.docs) {
    const item = doc.data();
    const key = canonicalMediaKey(item);
    if (wanted && key !== wanted) continue;
    const c = item.media?.classification;
    const state = getEnrichmentState(c, key);
    const outcome = key ? state.outcome : 'invalidIdentity';
    counts[outcome] = (counts[outcome] || 0) + 1;
    if (outcome === 'usable' && !wanted) continue;
    titles.push({
      mediaId: doc.id,
      title: item.media?.title || item.title || '',
      outcome,
      // Includes maintainer overrides. Personal tags are not read, so a title
      // listed here may still be grouped on a particular Shelf.
      missing: missingShelfEvidence(
        getEffectiveClassification(item).attributes,
      ),
      status: c?.enrichmentStatus || null,
      reason: c?.enrichmentReason || null,
      attempts: enrichmentAttempts(c),
      model: c?.model || null,
      classifiedAt: c?.classifiedAt
        ? new Date(c.classifiedAt).toISOString()
        : null,
      retry:
        state.retryAt === null
          ? 'only if evidence or policy changes'
          : state.retryAt <= now()
          ? 'due'
          : new Date(state.retryAt).toISOString(),
    });
  }
  if (wanted && !titles.length)
    throw new Error('No matching existing catalog record');
  log(JSON.stringify({ appId, counts, titles }, null, 2));
}

module.exports = { runAudit };

if (require.main === module)
  runAudit().catch((error) => {
    console.error(
      error.code
        ? 'Classification audit failed; check admin credentials and project access.'
        : error.message,
    );
    process.exitCode = 1;
  });
