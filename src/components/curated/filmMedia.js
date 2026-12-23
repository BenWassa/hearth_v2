import { getMediaDetails } from '../../services/mediaApi/client.js';

// Shared across rails and previews: deduplicate in-flight requests and cache
// results for this session. Small batches keep provider traffic bounded.
const cache = new Map();
// Two lanes: what the person is looking at goes first, guesses about what they
// will look at next wait behind it.
const queue = [];
const lowQueue = [];
const waiting = new Map();
let running = 0;
const drain = () => {
  while (running < 3 && (queue.length || lowQueue.length)) {
    running += 1;
    const job = (queue.length ? queue : lowQueue).shift();
    job().finally(() => {
      running -= 1;
      drain();
    });
  }
};
export const loadFilm = (film, { low = false } = {}) => {
  const id = String(film.tmdbId || '');
  if (!/^\d+$/.test(id)) return Promise.resolve(null);
  const cached = cache.get(id);
  if (cached && Date.now() - cached.at < 30 * 60 * 1000) {
    // Someone now needs a film that was only being guessed: move it up.
    const job = waiting.get(id);
    if (!low && job && lowQueue.includes(job)) {
      lowQueue.splice(lowQueue.indexOf(job), 1);
      queue.push(job);
    }
    return cached.promise;
  }
  const promise = new Promise((resolve) => {
    const job = async () => {
      waiting.delete(id);
      try {
        const data = await getMediaDetails({
          provider: 'tmdb',
          providerId: id,
          type: 'movie',
        });
        resolve(
          data?.provider === 'tmdb' &&
            String(data.providerId) === id &&
            (!data.type || data.type === 'movie')
            ? data
            : null,
        );
      } catch {
        resolve(null);
      }
    };
    waiting.set(id, job);
    (low ? lowQueue : queue).push(job);
  });
  cache.set(id, { promise, at: Date.now() });
  promise.then((data) => {
    if (!data && cache.get(id)?.promise === promise) cache.delete(id);
  });
  drain();
  return promise;
};
export const loadFilms = (films) => Promise.all(films.map((f) => loadFilm(f)));

// Speculative prefetch: fetch details quietly behind visible work, then warm
// the browser's image cache so the poster is ready when its row appears.
const warmed = new Set();
export const prefetchFilms = (films, { low = true } = {}) =>
  films.forEach((film) =>
    loadFilm(film, { low }).then((data) => {
      const url = data?.posterUrl || data?.poster;
      if (!url || warmed.has(url) || typeof Image === 'undefined') return;
      warmed.add(url);
      new Image().src = url;
    }),
  );

// Failed lookups are not cached, so calling the loader again after the
// connection returns fetches only what failed. Returns a cleanup function.
export const retryWhenOnline = (retry) => {
  if (typeof window === 'undefined') return () => {};
  const handler = () => retry();
  window.addEventListener('online', handler, { once: true });
  return () => window.removeEventListener('online', handler);
};
