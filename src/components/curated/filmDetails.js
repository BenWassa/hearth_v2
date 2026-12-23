import { loadFilm } from './filmMedia.js';
import { findByFilmId } from './watchlistFilm.js';

export function toDetailsItem(data, film) {
  const provider = 'tmdb';
  const providerId = String(film.tmdbId);
  const item = {
    type: 'movie',
    title: data?.title || film.title,
    year: film.year,
    provider,
    providerId,
    source: { provider, providerId, locale: 'en-US' },
  };
  if (!data) return item;
  return {
    ...item,
    poster: data.posterUrl,
    backdrop: data.backdropUrl,
    logo: data.logoUrl,
    overview: data.overview,
    genres: data.genres,
    runtimeMinutes: data.runtimeMinutes,
    actors: data.cast,
    director: data.directors?.[0],
    media: data,
  };
}

export async function openFilmDetails(film, items, onOpenItem) {
  const owned = findByFilmId(items, film.tmdbId);
  if (owned) return onOpenItem(owned);
  const data = await loadFilm(film);
  return onOpenItem(toDetailsItem(data, film));
}
