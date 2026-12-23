import { expect, it, vi } from 'vitest';
import { openFilmDetails } from './filmDetails.js';
import { loadFilm } from './filmMedia.js';
vi.mock('./filmMedia.js', () => ({ loadFilm: vi.fn() }));

const film = { id: 'catalog-id', tmdbId: 42, title: 'Example', year: 2001 };
const identity = {
  type: 'movie',
  title: film.title,
  year: film.year,
  provider: 'tmdb',
  providerId: '42',
  source: { provider: 'tmdb', providerId: '42', locale: 'en-US' },
};

it('opens the original owned item without fetching', async () => {
  const owned = { ...identity, id: 'library-id' };
  const open = vi.fn();
  loadFilm.mockClear();
  await openFilmDetails(film, [owned], open);
  expect(open.mock.calls[0][0]).toBe(owned);
  expect(loadFilm).not.toHaveBeenCalled();
});

it('loads an id-less movie with artwork, credits and TMDB identity', async () => {
  const data = {
    id: 42,
    posterUrl: 'poster',
    backdropUrl: 'backdrop',
    logoUrl: 'logo',
    overview: 'Synopsis',
    genres: ['Comedy'],
    runtimeMinutes: 95,
    cast: ['Actor'],
    directors: ['Director', 'Other'],
  };
  loadFilm.mockResolvedValueOnce(data);
  const open = vi.fn();
  await openFilmDetails(film, [], open);
  expect(loadFilm).toHaveBeenCalledWith(film);
  expect(open).toHaveBeenCalledExactlyOnceWith({
    ...identity,
    poster: 'poster',
    backdrop: 'backdrop',
    logo: 'logo',
    overview: 'Synopsis',
    genres: ['Comedy'],
    runtimeMinutes: 95,
    actors: ['Actor'],
    director: 'Director',
    media: data,
  });
  expect(open.mock.calls[0][0]).not.toHaveProperty('id');
});

it('opens the catalog identity when details are unavailable', async () => {
  loadFilm.mockResolvedValueOnce(null);
  const open = vi.fn();
  await openFilmDetails(film, [], open);
  expect(open).toHaveBeenCalledExactlyOnceWith(identity);
});
