import { expect, it, vi } from 'vitest';
import { getMediaDetails } from '../../services/mediaApi/client.js';
vi.mock('../../services/mediaApi/client.js', () => ({
  getMediaDetails: vi.fn(),
}));

it('refetches failures and mismatches but caches verified details', async () => {
  const { loadFilm } = await import('./filmMedia.js');
  const film = { tmdbId: 987654321 };
  getMediaDetails.mockReset();
  getMediaDetails.mockRejectedValueOnce(new Error('offline'));
  expect(await loadFilm(film)).toBeNull();
  getMediaDetails.mockResolvedValueOnce({
    provider: 'tmdb',
    providerId: 'wrong',
  });
  expect(await loadFilm(film)).toBeNull();
  const details = {
    provider: 'tmdb',
    providerId: String(film.tmdbId),
    type: 'movie',
  };
  getMediaDetails.mockResolvedValueOnce(details);
  expect(await loadFilm(film)).toEqual(details);
  expect(await loadFilm(film)).toEqual(details);
  expect(getMediaDetails).toHaveBeenCalledTimes(3);
});

it('retries once when the connection comes back, and can be cancelled', async () => {
  const { retryWhenOnline } = await import('./filmMedia.js');
  const retry = vi.fn();
  retryWhenOnline(retry);
  window.dispatchEvent(new Event('online'));
  window.dispatchEvent(new Event('online'));
  expect(retry).toHaveBeenCalledTimes(1);
  const cancelled = vi.fn();
  const stop = retryWhenOnline(cancelled);
  stop();
  window.dispatchEvent(new Event('online'));
  expect(cancelled).not.toHaveBeenCalled();
});

it('serves a film someone needs before films only being guessed at', async () => {
  const { loadFilm, prefetchFilms } = await import('./filmMedia.js');
  getMediaDetails.mockReset();
  const order = [];
  const release = [];
  getMediaDetails.mockImplementation(({ providerId }) => {
    order.push(providerId);
    return new Promise((resolve) =>
      release.push(() =>
        resolve({ provider: 'tmdb', providerId, type: 'movie' }),
      ),
    );
  });
  const ids = [701, 702, 703, 704, 705];
  // Three guesses fill every slot, two more guesses wait, then one is needed.
  prefetchFilms(ids.slice(0, 5).map((tmdbId) => ({ tmdbId })));
  const needed = loadFilm({ tmdbId: 705 });
  expect(order).toEqual(['701', '702', '703']);
  release.splice(0).forEach((done) => done());
  await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
  expect(order.slice(3)).toEqual(['705', '704']);
  release.splice(0).forEach((done) => done());
  expect((await needed)?.providerId).toBe('705');
});
