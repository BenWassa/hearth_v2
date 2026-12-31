const test = require('node:test');
const assert = require('node:assert/strict');
const { runAudit } = require('../../scripts/auditClassification.cjs');

test('audit explains unfinished catalog titles without reading households or writing', async () => {
  const { classifyMedia } = await import(
    '../../src/domain/media/classification.mjs'
  );
  const title = (providerId, fields, facets = {}) => {
    const item = {
      source: { provider: 'tmdb', providerId },
      media: { type: 'movie', title: `Film ${providerId}` },
    };
    const base = classifyMedia(item);
    item.media.classification = {
      ...base,
      pipelineVersion: base.version,
      classifiedAt: 1000,
      ...fields,
      attributes: { ...base.attributes, ...facets },
    };
    return item;
  };
  const known = { value: 'medium', confidence: 'high', method: 'gemini' };
  const records = {
    'tmdb:1': title(
      '1',
      { enrichmentStatus: 'complete' },
      { attentionDemand: known },
    ),
    'tmdb:2': title('2', {
      enrichmentStatus: 'invalid',
      enrichmentReason: 'finish_reason',
      enrichmentAttempts: 2,
      retryAfter: 5000,
    }),
    'tmdb:3': title('3', {
      enrichmentStatus: 'complete',
      enrichmentAttempts: 3,
      retryAfter: null,
    }),
    legacy: { title: 'No identity' },
  };
  const paths = [];
  const run = async (argv) => {
    let output;
    await runAudit({
      argv,
      appId: 'app',
      now: () => 6000,
      log: (text) => {
        output = JSON.parse(text);
      },
      getDb: () => ({
        collection: (path) => {
          paths.push(path);
          return {
            get: async () => ({
              docs: Object.entries(records).map(([id, data]) => ({
                id,
                data: () => data,
              })),
            }),
          };
        },
      }),
    });
    return output;
  };
  const report = await run([]);
  assert.deepEqual(report.counts, {
    usable: 1,
    deferred: 1,
    exhausted: 1,
    invalidIdentity: 1,
  });
  assert.deepEqual(
    report.titles.map(({ mediaId }) => mediaId),
    ['tmdb:2', 'tmdb:3', 'legacy'],
  );
  const [invalid, exhausted] = report.titles;
  assert.equal(invalid.reason, 'finish_reason');
  assert.equal(invalid.retry, 'due');
  assert.equal(invalid.attempts, 2);
  assert.deepEqual(exhausted.missing, ['vibe', 'energy']);
  assert.match(exhausted.retry, /only if/);
  assert.equal(
    (await run(['--id=1', '--type=movie'])).titles[0].outcome,
    'usable',
  );
  await assert.rejects(run(['--id=9', '--type=movie']), /No matching/);
  await assert.rejects(run(['--id=9']), /together/);
  assert.deepEqual([...new Set(paths)], ['artifacts/app/media_catalog']);
});
