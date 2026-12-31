import {
  startClassificationBackfill,
  requestClassification,
} from './classificationQueue.js';
import {
  CLASSIFIER_VERSION,
  classificationRevision,
  classifyMedia,
} from '../../domain/media/classification.mjs';
const item = {
  id: 'tmdb:603',
  source: { provider: 'tmdb', providerId: '603' },
  type: 'movie',
  title: 'Film',
  note: 'private',
  userState: { vibe: 'visual' },
};
const known = (value) => ({ value, confidence: 'high', method: 'gemini' });
const classified = (providerId, fields = {}, facets = {}) => {
  const base = classifyMedia({
    ...item,
    source: { provider: 'tmdb', providerId },
  });
  return {
    ...base,
    pipelineVersion: CLASSIFIER_VERSION,
    enrichmentStatus: 'complete',
    classifiedAt: 1000,
    retryAfter: null,
    ...fields,
    attributes: { ...base.attributes, ...facets },
  };
};
const sorted = { attentionDemand: known('low'), comfort: known('high') };
const result = classified('603', {}, sorted);
const storage = () => {
  const map = new Map();
  return {
    getItem: (key) => map.get(key),
    setItem: (key, value) => map.set(key, value),
  };
};

describe('classification pending queue', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it('processes canonical titles once, preserves personal data and skips cached work across sessions', async () => {
    const request = vi
      .fn()
      .mockResolvedValue([
        { id: '603', type: 'movie', ok: true, data: result },
      ]);
    const onResult = vi.fn();
    const store = storage();
    const args = {
      getItems: () => [item, { ...item, id: 'duplicate' }],
      getToken: async () => 'token',
      onResult,
      request,
      storage: store,
    };
    let stop = startClassificationBackfill(args);
    await vi.advanceTimersByTimeAsync(5000);
    stop();
    expect(request).toHaveBeenCalledOnce();
    expect(request.mock.calls[0][0]).toMatchObject({
      items: [{ id: '603', type: 'movie' }],
      token: 'token',
    });
    expect(request.mock.calls[0][0]).not.toHaveProperty('note');
    expect(onResult).toHaveBeenCalledWith(item, result);
    stop = startClassificationBackfill(args);
    await vi.advanceTimersByTimeAsync(5000);
    stop();
    expect(request).toHaveBeenCalledOnce();
  });
  it('retries after offline failure, caps attempts at three per session, and survives restarting', async () => {
    const request = vi.fn().mockRejectedValue(new Error('offline'));
    const store = storage();
    const args = {
      getItems: () => [item],
      getToken: async () => 'token',
      onResult: vi.fn(),
      request,
      storage: store,
    };
    let stop = startClassificationBackfill(args);
    await vi.advanceTimersByTimeAsync(60 * 60000);
    expect(request).toHaveBeenCalledTimes(3);
    stop();
    request.mockResolvedValue([
      { id: '603', type: 'movie', ok: true, data: result },
    ]);
    stop = startClassificationBackfill(args);
    await vi.advanceTimersByTimeAsync(1001);
    stop();
    expect(request).toHaveBeenCalledTimes(4);
    expect(args.onResult).toHaveBeenCalledOnce();
  });
  it('cancels pending results on space changes or exit', async () => {
    let finish;
    const onResult = vi.fn();
    const request = vi.fn(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const stop = startClassificationBackfill({
      getItems: () => [item],
      getToken: async () => 'token',
      onResult,
      request,
      storage: storage(),
    });
    await vi.advanceTimersByTimeAsync(1000);
    stop();
    finish([{ id: '603', type: 'movie', ok: true, data: result }]);
    await Promise.resolve();
    expect(onResult).not.toHaveBeenCalled();
    expect(request.mock.calls[0][0].signal.aborted).toBe(true);
  });
  it('sends only canonical public identity and bearer auth to the backend', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, data: result }),
    });
    vi.stubGlobal('fetch', fetchMock);
    await requestClassification({ id: '603', type: 'movie', token: 'token' });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/media/classify');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      id: '603',
      type: 'movie',
    });
  });
});

it('reclassifies when public source evidence changes, without waiting for cache age', async () => {
  vi.useFakeTimers();
  let items = [item];
  const request = vi
    .fn()
    .mockResolvedValue([{ id: '603', type: 'movie', ok: true, data: result }]);
  const stop = startClassificationBackfill({
    getItems: () => items,
    getToken: async () => 'token',
    onResult: vi.fn(),
    request,
    storage: storage(),
  });
  try {
    await vi.advanceTimersByTimeAsync(2000);
    expect(request).toHaveBeenCalledOnce();
    items = [{ ...item, keywords: ['heist'] }];
    await vi.advanceTimersByTimeAsync(35000);
    expect(request).toHaveBeenCalledTimes(2);
  } finally {
    stop();
    vi.useRealTimers();
  }
});

it('batches ten, isolates failures, coalesces results and counts only unfinished titles', async () => {
  vi.useFakeTimers();
  const titles = Array.from({ length: 12 }, (_, i) => ({
    ...item,
    id: `tmdb:${i + 1}`,
    source: { provider: 'tmdb', providerId: String(i + 1) },
  }));
  titles.push({
    ...item,
    source: { provider: 'tmdb', providerId: '99' },
    media: { type: 'movie', classification: classified('99', {}, sorted) },
  });
  const request = vi.fn(async ({ items }) =>
    items.map(({ id, type }) =>
      id === '2'
        ? { id, type, ok: false, code: 'UNAVAILABLE' }
        : { id, type, ok: true, data: { ...result, key: `tmdb:movie:${id}` } },
    ),
  );
  const onBatchResult = vi.fn();
  const onProgress = vi.fn();
  const onResult = vi.fn();
  const stop = startClassificationBackfill({
    getItems: () => titles,
    getToken: async () => 'token',
    request,
    onResult,
    onBatchResult,
    onProgress,
    storage: storage(),
  });
  try {
    await vi.advanceTimersByTimeAsync(1000);
    expect(request.mock.calls[0][0].items).toHaveLength(10);
    expect(onResult).toHaveBeenCalledTimes(9);
    expect(onBatchResult).toHaveBeenCalledOnce();
    expect(onBatchResult.mock.calls[0][0]).toHaveLength(9);
    expect(onProgress).toHaveBeenLastCalledWith({
      processed: 9,
      failed: 1,
      pending: 3,
    });
    await vi.advanceTimersByTimeAsync(1200);
    expect(request.mock.calls[1][0].items).toHaveLength(2);
    expect(onProgress).toHaveBeenLastCalledWith({
      processed: 11,
      failed: 1,
      pending: 1,
    });
    await vi.advanceTimersByTimeAsync(60 * 60000);
    expect(
      request.mock.calls.filter(([args]) =>
        args.items.some(({ id }) => id === '2'),
      ),
    ).toHaveLength(3);
    expect(onProgress).toHaveBeenLastCalledWith({
      processed: 11,
      failed: 3,
      pending: 1,
    });
  } finally {
    stop();
    vi.useRealTimers();
  }
});

it('bounds persistence concurrency and sends only batch identities', async () => {
  vi.useFakeTimers();
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ ok: true, data: [] }),
  });
  vi.stubGlobal('fetch', fetchMock);
  const { requestClassificationBatch } = await import(
    './classificationQueue.js'
  );
  await requestClassificationBatch({
    items: [{ id: '603', type: 'movie', note: 'private' }],
    token: 'token',
  });
  expect(fetchMock.mock.calls[0][0]).toBe('/api/media/classify-batch');
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
    items: [{ id: '603', type: 'movie' }],
  });
  let active = 0;
  let peak = 0;
  const releases = [];
  const titles = Array.from({ length: 10 }, (_, i) => ({
    ...item,
    source: { provider: 'tmdb', providerId: String(i + 1) },
  }));
  const stop = startClassificationBackfill({
    getItems: () => titles,
    getToken: async () => 'token',
    storage: storage(),
    request: async ({ items }) =>
      items.map(({ id, type }) => ({
        id,
        type,
        ok: true,
        data: { ...result, key: `tmdb:movie:${id}` },
      })),
    onResult: async () => {
      peak = Math.max(peak, ++active);
      await new Promise((resolve) => releases.push(resolve));
      active--;
    },
  });
  try {
    await vi.advanceTimersByTimeAsync(1000);
    expect(active).toBe(3);
    for (let i = 0; i < 10; i++) {
      releases.shift()();
      await vi.advanceTimersByTimeAsync(0);
    }
    expect(peak).toBe(3);
  } finally {
    stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it('isolates whole-batch 429 and timeout failures with persisted 15-minute retries and a three-attempt cap', async () => {
  vi.useFakeTimers();
  const startedAt = Date.now();
  const titles = Array.from({ length: 21 }, (_, index) => ({
    ...item,
    source: { provider: 'tmdb', providerId: String(index + 1) },
  }));
  const store = storage();
  const onResult = vi.fn();
  const fetchMock = vi.fn(async (_url, options) => {
    const { items } = JSON.parse(options.body);
    if (items.some(({ id }) => Number(id) <= 10)) {
      return {
        ok: false,
        status: 429,
        json: async () => ({ ok: false, error: { code: 'RATE_LIMITED' } }),
      };
    }
    if (items.some(({ id }) => Number(id) <= 20)) {
      throw new DOMException('Request timed out', 'TimeoutError');
    }
    return {
      ok: true,
      json: async () => ({
        ok: true,
        data: items.map(({ id, type }) => ({
          id,
          type,
          ok: true,
          data: { ...result, key: `tmdb:movie:${id}` },
        })),
      }),
    };
  });
  vi.stubGlobal('fetch', fetchMock);
  const stop = startClassificationBackfill({
    getItems: () => titles,
    getToken: async () => 'stub',
    onResult,
    storage: store,
  });
  const state = (id) =>
    JSON.parse(store.getItem(`hearth:classification:default:tmdb:movie:${id}`));
  try {
    await vi.advanceTimersByTimeAsync(3400);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(onResult).toHaveBeenCalledOnce();
    expect(onResult.mock.calls[0][0]).toBe(titles[20]);
    for (let id = 1; id <= 20; id++) {
      expect(state(id)).toMatchObject({
        completed: false,
        version: CLASSIFIER_VERSION,
        retryAt: startedAt + (id <= 10 ? 1000 : 2200) + 15 * 60000,
      });
      expect(typeof state(id).signature).toBe('string');
    }
    expect(state(21).completed).toBe(true);
    await vi.advanceTimersByTimeAsync(15 * 60000 - 3401);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(60 * 60000);
    const attempts = new Map();
    for (const [url, options] of fetchMock.mock.calls) {
      expect(url).toBe('/api/media/classify-batch');
      for (const { id } of JSON.parse(options.body).items)
        attempts.set(id, (attempts.get(id) || 0) + 1);
    }
    for (let id = 1; id <= 20; id++) {
      expect(attempts.get(String(id))).toBe(3);
      expect(state(id).completed).toBe(false);
      expect(state(id).retryAt).toBeGreaterThan(startedAt + 30 * 60000);
    }
    expect(attempts.get('21')).toBe(1);
    expect(onResult).toHaveBeenCalledOnce();
  } finally {
    stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it.each([404, 405])(
  'pauses the whole queue on HTTP %s without parsing HTML or failing titles',
  async (status) => {
    vi.useFakeTimers();
    const json = vi.fn().mockRejectedValue(new SyntaxError('HTML response'));
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status, json });
    vi.stubGlobal('fetch', fetchMock);
    const store = storage();
    const onProgress = vi.fn();
    const stop = startClassificationBackfill({
      getItems: () =>
        Array.from({ length: 25 }, (_, i) => ({
          ...item,
          source: { provider: 'tmdb', providerId: String(i + 1) },
        })),
      getToken: async () => 'token',
      onResult: vi.fn(),
      onProgress,
      storage: store,
    });
    try {
      await vi.advanceTimersByTimeAsync(60 * 60000);
      expect(fetchMock).toHaveBeenCalledOnce();
      expect(json).not.toHaveBeenCalled();
      expect(onProgress).toHaveBeenCalledExactlyOnceWith({
        processed: 0,
        failed: 0,
        pending: 25,
      });
      expect(
        store.getItem('hearth:classification:default:tmdb:movie:1'),
      ).toBeUndefined();
    } finally {
      stop();
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  },
);

it('sends demo classification to its isolated endpoint using only public identities', async () => {
  const { requestClassificationBatch } = await import(
    './classificationQueue.js'
  );
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ ok: true, data: [] }),
  });
  vi.stubGlobal('fetch', fetchMock);
  try {
    await requestClassificationBatch({
      items: [{ id: '603', type: 'movie', note: 'private' }],
      token: 'anonymous-token',
      demo: true,
    });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/media/classify-demo');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      items: [{ id: '603', type: 'movie' }],
    });
  } finally {
    vi.unstubAllGlobals();
  }
});

describe('recovery of unfinished titles', () => {
  const HOUR = 60 * 60000;
  const DAY = 24 * HOUR;
  const START = Date.UTC(2026, 11, 1);
  const title = (id, classification, extra = {}) => ({
    id: `tmdb:${id}`,
    source: { provider: 'tmdb', providerId: id },
    type: 'movie',
    title: 'Film',
    media: {
      type: 'movie',
      title: 'Film',
      ...(classification ? { classification } : {}),
    },
    ...extra,
  });
  // Holds a library the way the app does: results are saved, then shown.
  const open = ({ library, answer, store = storage(), ...options }) => {
    const request = vi.fn(async ({ items }) =>
      items.map(({ id, type }) => {
        const data = answer(id);
        return typeof data === 'string'
          ? { id, type, ok: false, code: data }
          : { id, type, ok: true, data };
      }),
    );
    const onDiagnostics = vi.fn();
    const stop = startClassificationBackfill({
      getItems: () => library.items,
      getToken: async () => 'token',
      onResult: async () => true,
      onBatchResult: (results) => {
        const byId = new Map(
          results.map((entry) => [entry.item.id, entry.classification]),
        );
        library.items = library.items.map((entry) =>
          byId.has(entry.id)
            ? {
                ...entry,
                media: { ...entry.media, classification: byId.get(entry.id) },
              }
            : entry,
        );
      },
      request,
      storage: store,
      onDiagnostics,
      ...options,
    });
    const asked = () =>
      request.mock.calls.map(([{ items }]) => items.map(({ id }) => id));
    const counts = () => onDiagnostics.mock.lastCall[0];
    return { stop, request, asked, counts, store };
  };
  const finished = (id) => classified(id, { classifiedAt: Date.now() }, sorted);
  let session;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
  });
  afterEach(() => {
    session?.stop();
    vi.useRealTimers();
  });

  it('honours the stored deadline on a new device, then recovers without a reload', async () => {
    const library = {
      items: [
        title(
          '1',
          classified('1', {
            enrichmentStatus: 'budget',
            classifiedAt: START - 22 * HOUR,
            retryAfter: START + 2 * HOUR,
          }),
        ),
      ],
    };
    session = open({ library, answer: finished });
    await vi.advanceTimersByTimeAsync(2 * HOUR - 60000);
    expect(session.request).not.toHaveBeenCalled();
    expect(session.counts()).toMatchObject({ deferred: 1, usable: 0 });
    await vi.advanceTimersByTimeAsync(2 * 60000);
    expect(session.asked()).toEqual([['1']]);
    expect(session.counts()).toMatchObject({ deferred: 0, usable: 1 });
    await vi.advanceTimersByTimeAsync(40 * DAY);
    expect(session.request).toHaveBeenCalledOnce();
  }, 30000);

  it('recovers old stranded records despite 30-day markers, and leaves sorted titles alone', async () => {
    const store = storage();
    const items = [
      title('1', classified('1', { enrichmentStatus: 'disabled' })),
      title('2', classified('2')),
      title('3', classified('3', {}, sorted)),
      title('4'),
    ];
    for (const entry of items)
      store.setItem(
        `hearth:classification:default:tmdb:movie:${entry.source.providerId}`,
        JSON.stringify({
          version: CLASSIFIER_VERSION,
          signature: classificationRevision(entry),
          completed: true,
          retryAt: START + 30 * DAY,
        }),
      );
    session = open({ library: { items }, answer: finished, store });
    await vi.advanceTimersByTimeAsync(5000);
    expect(session.asked()).toEqual([['4', '1', '2']]);
  });

  it('tests a disabled backend with one title a day, then recovers the whole library once enabled', async () => {
    const library = {
      items: Array.from({ length: 12 }, (_, i) =>
        title(
          String(i + 1),
          classified(String(i + 1), { enrichmentStatus: 'disabled' }),
        ),
      ),
    };
    let enabled = false;
    const answer = (id) =>
      enabled
        ? finished(id)
        : classified(id, {
            enrichmentStatus: 'disabled',
            classifiedAt: Date.now(),
            retryAfter: Date.now() + DAY,
          });
    session = open({ library, answer });
    await vi.advanceTimersByTimeAsync(DAY - 60000);
    expect(session.asked()).toEqual([['1']]);
    enabled = true;
    await vi.advanceTimersByTimeAsync(2 * 60000);
    expect(session.asked().slice(1).flat().sort()).toEqual(
      library.items.map(({ source }) => source.providerId).sort(),
    );
    expect(session.counts()).toMatchObject({ unavailable: 0, usable: 12 });
  });

  it('stops asking for exhausted titles except a weekly policy check, and skips titles tags already sort', async () => {
    const exhausted = (id) =>
      classified(id, { classifiedAt: START, enrichmentAttempts: 3 });
    const library = {
      items: [
        title('1', exhausted('1')),
        title('2', classified('2'), { vibe: 'visual', energy: 'light' }),
      ],
    };
    session = open({ library, answer: exhausted });
    await vi.advanceTimersByTimeAsync(6 * DAY);
    expect(session.request).not.toHaveBeenCalled();
    expect(session.counts()).toMatchObject({ exhausted: 1, usable: 1 });
    await vi.advanceTimersByTimeAsync(2 * DAY);
    expect(session.asked()).toEqual([['1']]);
    await vi.advanceTimersByTimeAsync(5 * DAY);
    expect(session.request).toHaveBeenCalledOnce();
  }, 30000);

  it('recovers a long-lived session after three quick failures and a cooldown', async () => {
    let online = false;
    session = open({
      library: { items: [title('1')] },
      answer: (id) => (online ? finished(id) : 'METADATA_UNAVAILABLE'),
    });
    await vi.advanceTimersByTimeAsync(5 * HOUR);
    expect(session.request).toHaveBeenCalledTimes(3);
    online = true;
    await vi.advanceTimersByTimeAsync(2 * HOUR);
    expect(session.request).toHaveBeenCalledTimes(4);
    expect(session.counts()).toMatchObject({
      usable: 1,
      failures: { provider: 3 },
    });
  });

  it('separates identity, malformed and unsaved results in diagnostics', async () => {
    const library = {
      items: [title('1'), title('2'), { id: 'manual', title: 'Typed in' }],
    };
    session = open({
      library,
      answer: (id) => (id === '1' ? 'IDENTITY_NOT_FOUND' : finished(id)),
      onResult: async () => false,
    });
    await vi.advanceTimersByTimeAsync(20 * HOUR);
    expect(session.asked()).toEqual([['1', '2']]);
    expect(session.counts()).toMatchObject({
      invalidIdentity: 1,
      missing: 1,
      usable: 1,
      failures: { identity: 1, persistence: 1, provider: 0 },
    });
  });

  it('checks again when a saved result never reached the catalog', async () => {
    const library = { items: [title('1')] };
    const store = storage();
    session = open({
      library: { items: [...library.items] },
      answer: finished,
      store,
    });
    await vi.advanceTimersByTimeAsync(5000);
    session.stop();
    session = open({ library, answer: finished, store });
    await vi.advanceTimersByTimeAsync(5 * HOUR);
    expect(session.request).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2 * HOUR);
    expect(session.request).toHaveBeenCalledOnce();
  });

  it('refreshes a sorted title only when newer catalog facts differ', async () => {
    const sortedTitle = (id, fetchedAt, keywords) => {
      const entry = title(id, classified(id, {}, sorted));
      entry.source.fetchedAt = fetchedAt;
      entry.media.keywords = keywords;
      return entry;
    };
    session = open({
      library: {
        items: [
          sortedTitle('1', 500, ['heist']),
          sortedTitle('2', 2000, []),
          sortedTitle('3', 2000, ['heist']),
        ],
      },
      answer: finished,
    });
    await vi.advanceTimersByTimeAsync(DAY);
    expect(session.asked()).toEqual([['3']]);
  });

  it('works on the unfinished copy when two records share an identity', async () => {
    const library = {
      items: [
        title('1', classified('1', {}, sorted)),
        { ...title('1'), id: 'tmdb:movie:1' },
      ],
    };
    session = open({ library, answer: finished });
    await vi.advanceTimersByTimeAsync(5000);
    expect(session.asked()).toEqual([['1']]);
    expect(library.items[1].media.classification).toBeTruthy();
  });
});
