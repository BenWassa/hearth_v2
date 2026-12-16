import { beforeEach, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => ({
  collection: vi.fn((...args) => args),
  doc: vi.fn((...args) => args),
  onSnapshot: vi.fn(),
  setDoc: vi.fn(),
  deleteDoc: vi.fn(),
  serverTimestamp: vi.fn(() => 'server-time'),
}));
vi.mock('firebase/firestore', () => sdk);

import {
  isFeedbackKey,
  saveRecommendationFeedback,
  subscribeRecommendationFeedback,
} from './recommendationFeedback.js';

const context = { db: 'db', appId: 'app', spaceId: 'home' };
const path = [
  'db',
  'artifacts',
  'app',
  'spaces',
  'home',
  'recommendation_feedback',
];
const key = 'tmdb:movie:123';
beforeEach(() => vi.clearAllMocks());

it.each([key, 'tmdb:movie:1234567890'])('accepts %s', (value) => {
  expect(isFeedbackKey(value)).toBe(true);
});

it.each([
  null,
  '',
  'tmdb:tv:123',
  'tmdb:123',
  'tmdb:movie:12345678901',
  'tmdb:movie:12/3',
  key + '\n',
])('rejects %j', (value) => expect(isFeedbackKey(value)).toBe(false));

it.each(['seen', 'not_for_us'])(
  'saves %s with a server timestamp',
  async (state) => {
    await saveRecommendationFeedback({ ...context, key, state });
    expect(sdk.setDoc).toHaveBeenCalledWith([...path, key], {
      state,
      updatedAt: 'server-time',
    });
  },
);

it('deletes feedback when reset', async () => {
  await saveRecommendationFeedback({ ...context, key, state: null });
  expect(sdk.deleteDoc).toHaveBeenCalledWith([...path, key]);
  expect(sdk.setDoc).not.toHaveBeenCalled();
});

it.each([
  { state: 'hide' },
  { state: undefined },
  { key: 'bad/path' },
  { spaceId: '' },
])('rejects invalid writes %j', async (override) => {
  await expect(
    saveRecommendationFeedback({ ...context, key, state: 'seen', ...override }),
  ).rejects.toThrow();
  expect(sdk.doc).not.toHaveBeenCalled();
});

it('subscribes to household feedback and ignores malformed entries', () => {
  const onNext = vi.fn();
  const onError = vi.fn();
  const unsubscribe = vi.fn();
  sdk.onSnapshot.mockReturnValue(unsubscribe);
  expect(subscribeRecommendationFeedback({ ...context, onNext, onError })).toBe(
    unsubscribe,
  );
  const [reference, receive, error] = sdk.onSnapshot.mock.calls[0];
  expect(reference).toEqual(path);
  expect(error).toBe(onError);
  receive({
    docs: [
      { id: key, data: () => ({ state: 'seen' }) },
      { id: 'tmdb:movie:456', data: () => ({ state: 'not_for_us' }) },
      { id: 'tmdb:movie:789', data: () => ({ state: 'hide' }) },
      { id: 'invalid', data: () => ({ state: 'seen' }) },
    ],
  });
  expect(onNext).toHaveBeenLastCalledWith({
    [key]: 'seen',
    'tmdb:movie:456': 'not_for_us',
  });
  receive({ docs: [] });
  expect(onNext).toHaveBeenLastCalledWith({});
});
