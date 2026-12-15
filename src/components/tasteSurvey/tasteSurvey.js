import {
  distinctShelfItems,
  getShelfItemIdentity,
  isFeatureFilm,
} from '../../domain/media/collectionEligibility.js';
import { getPosterSrc } from '../../utils/poster.js';

export const BATCH_SIZE = 8;

// Worst to best, left to right. One word each, no repeated first letters.
export const ANSWERS = [
  { key: 'bad', label: 'Bad', score: -1 },
  { key: 'okay', label: 'Okay', score: 0 },
  { key: 'good', label: 'Good', score: 0.5 },
  { key: 'amazing', label: 'Amazing', score: 1 },
];

// Only films already watched, with a cover, one per film.
export const getSurveyPool = (items = []) =>
  distinctShelfItems(
    items.filter(
      (item) =>
        item?.status === 'watched' && isFeatureFilm(item) && item.poster,
    ),
  ).map((item) => ({
    id: getShelfItemIdentity(item),
    title: item.title || item.media?.title || 'Untitled',
    poster: getPosterSrc(item),
  }));

const emptyState = () => ({ answers: {}, batch: [], i: 0, batchNo: 0 });
const storageKey = (spaceId) => `hearth-taste-survey-dev:${spaceId || 'local'}`;

// Dev test only: answers stay on this device, nothing is sent anywhere.
export const loadSurvey = (spaceId) => {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey(spaceId)));
    return parsed && typeof parsed.answers === 'object'
      ? { ...emptyState(), ...parsed }
      : emptyState();
  } catch {
    return emptyState();
  }
};

export const saveSurvey = (spaceId, state) => {
  try {
    localStorage.setItem(storageKey(spaceId), JSON.stringify(state));
  } catch {
    // Storage full or blocked: the test just will not resume.
  }
};

export const resetSurvey = (spaceId) => {
  try {
    localStorage.removeItem(storageKey(spaceId));
  } catch {
    // ignore
  }
};

// Next films not yet answered and not in an earlier set, in shelf order.
export const startNextBatch = (state, pool) => {
  const used = new Set(Object.keys(state.answers));
  const batch = pool
    .filter((film) => !used.has(film.id))
    .slice(0, BATCH_SIZE)
    .map((film) => film.id);
  return { ...state, batch, i: 0, batchNo: state.batchNo + 1 };
};
