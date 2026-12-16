import { expect, it } from 'vitest';
import { getNextSagaStep, getNextSeason, isSuggestible } from './watchOrder.js';

const now = new Date(2026, 11, 15);
const original = {
  key: 'tmdb:movie:1',
  year: '2020',
  releaseDate: '2020-01-01',
  owned: false,
};
const sequel = {
  key: 'tmdb:movie:2',
  year: '2021',
  releaseDate: '2021-01-01',
  owned: true,
};
const saga = { parts: [sequel, original], now };

it('waits for an off-shelf predecessor and uses release order', () => {
  expect(getNextSagaStep(saga)).toBeNull();
  expect(
    getNextSagaStep({ ...saga, watchedKeys: new Set([original.key]) }),
  ).toBe(sequel);
});

it('counts Seen it as watched, but dismissal alone does not unlock a sequel', () => {
  expect(
    getNextSagaStep({ ...saga, feedback: { [original.key]: 'seen' } }),
  ).toBe(sequel);
  expect(
    getNextSagaStep({ ...saga, feedback: { [original.key]: 'not_for_us' } }),
  ).toBeNull();
  expect(
    getNextSagaStep({
      ...saga,
      watchedKeys: new Set([original.key]),
      feedback: { [original.key]: 'not_for_us' },
    }),
  ).toBe(sequel);
  expect(
    isSuggestible({
      key: original.key,
      feedback: { [original.key]: 'not_for_us' },
    }),
  ).toBe(false);
  expect(isSuggestible({ key: original.key })).toBe(true);
});

it.each([
  { year: 2027, releaseDate: '' },
  { year: 2026, releaseDate: '2026-12-16' },
  { year: 2026, releaseDate: '' },
  { year: '', releaseDate: '2021-01-01' },
  { year: '2021 or 2022' },
  { year: '2020', releaseDate: '' },
  { year: '2021', releaseDate: '2021-02-30' },
])('suppresses future or unclear release data %j', (override) => {
  expect(
    getNextSagaStep({
      now,
      parts: [original, { ...sequel, ...override }],
      watchedKeys: new Set([original.key]),
    }),
  ).toBeNull();
});

it('uses exact dates to order films within a year', () => {
  const later = { ...sequel, year: '2020', releaseDate: '2020-04-01' };
  expect(
    getNextSagaStep({
      parts: [later, original],
      now,
      watchedKeys: new Set([original.key]),
    }),
  ).toBe(later);
});

it('does not infer an order for catalog anthologies', () => {
  const parts = [
    { ...original, media: { collection: { providerId: '645' } } },
    sequel,
  ];
  expect(
    getNextSagaStep({ parts, now, watchedKeys: new Set([original.key]) }),
  ).toBeNull();
});

const first = {
  number: 1,
  episodeCount: 2,
  episodes: [{ number: 1 }, { number: 2 }],
};
const second = { number: 2, airDate: '2026-12-15' };
const progress = { s1e1: true, s1e2: true };
const nextSeason = (seasons, episodeProgress = progress) =>
  getNextSeason({
    show: { showData: { seasons }, userState: { episodeProgress } },
    now,
  });

it('returns the immediate aired season after a fully watched season', () => {
  expect(nextSeason([second, first])).toBe(second);
  expect(nextSeason([first, second], { s1e1: true })).toBeNull();
  expect(nextSeason([{ ...first, episodeCount: 3 }, second])).toBeNull();
  expect(nextSeason([first, { ...second, number: 3 }])).toBeNull();
});

it.each(['2026-12-16', '', 'unknown'])(
  'suppresses unreleased or undated seasons (%s)',
  (airDate) => {
    expect(nextSeason([first, { ...second, airDate }])).toBeNull();
  },
);
