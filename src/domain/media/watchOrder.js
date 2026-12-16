import { isEpisodeWatched } from '../../components/ItemDetailsModal/utils/showProgress.js';
import { COLLECTION_CATALOG } from '../../config/collectionCatalog.js';
import { startOfLocalDay, toLocalDate } from '../../utils/releaseDates.js';
import { getCollectionIdentity } from './collectionEligibility.js';
import { getShowSeasonsForMetadata } from './metadata.js';
import { byRelease } from './sagaDetails.js';

const releaseDay = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return null;
  const date = toLocalDate(value);
  const [year, month, day] = value.split('-').map(Number);
  return date &&
    date.getFullYear() === year &&
    date.getMonth() + 1 === month &&
    date.getDate() === day
    ? date
    : null;
};

export const isSuggestible = ({ key, feedback = {} }) =>
  feedback[key] !== 'not_for_us';

export const getNextSagaStep = ({
  parts,
  watchedKeys = new Set(),
  feedback = {},
  now = new Date(),
}) => {
  if (
    parts.some(
      (part) =>
        !/^[1-9][0-9]{3}$/.test(String(part.year)) ||
        COLLECTION_CATALOG[getCollectionIdentity(part)]?.sequenceMode ===
          'anthology',
    )
  )
    return null;

  const dated = parts.map((part) => ({
    part,
    year: Number(part.year),
    date: releaseDay(part.releaseDate),
  }));
  if (
    dated.some(
      ({ part, year, date }) =>
        part.releaseDate && date?.getFullYear() !== year,
    )
  )
    return null;

  const ordered = byRelease(dated.sort((a, b) => a.date - b.date));
  if (
    ordered.some(({ year, date }, index) => {
      const previous = ordered[index - 1];
      return (
        previous?.year === year &&
        (!date || !previous.date || +date === +previous.date)
      );
    })
  )
    return null;

  const index = ordered.findIndex(
    ({ part }) => !watchedKeys.has(part.key) && feedback[part.key] !== 'seen',
  );
  // A suggestion requires a started saga and every earlier part watched.
  if (index <= 0) return null;
  const { part, year, date } = ordered[index];
  const aired = date ? date <= startOfLocalDay(now) : year < now.getFullYear();
  return aired && isSuggestible({ key: part.key, feedback }) ? part : null;
};

const seasonNumber = (season) =>
  Number(season.number ?? season.seasonNumber ?? season.season_number);

const isSeasonComplete = (season, progress) => {
  const episodes = season.episodes ?? [];
  const count = Number(season.episodeCount ?? season.episode_count);
  return (
    episodes.length > 0 &&
    !(count > episodes.length) &&
    episodes.every((episode) =>
      isEpisodeWatched(progress, {
        seasonNumber: seasonNumber(season),
        ...episode,
      }),
    )
  );
};

export const getNextSeason = ({ show, now = new Date() }) => {
  const seasons = getShowSeasonsForMetadata(show)
    .filter(
      (season) =>
        Number.isInteger(seasonNumber(season)) && seasonNumber(season) > 0,
    )
    .sort((a, b) => seasonNumber(a) - seasonNumber(b));
  const progress = show?.userState?.episodeProgress || show?.episodeProgress;
  const index = seasons.findIndex(
    (season) => !isSeasonComplete(season, progress),
  );
  if (index <= 0) return null;

  const next = seasons[index];
  if (seasonNumber(next) !== seasonNumber(seasons[index - 1]) + 1) return null;
  const airDate = releaseDay(next.airDate || next.air_date);
  return airDate && airDate <= startOfLocalDay(now) ? next : null;
};
