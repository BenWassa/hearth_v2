import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';

export const isFeedbackKey = (key) =>
  typeof key === 'string' && /^tmdb:movie:[0-9]{1,10}$/.test(key);

const isFeedbackState = (state) => state === 'seen' || state === 'not_for_us';

export const subscribeRecommendationFeedback = ({
  db,
  appId,
  spaceId,
  onNext,
  onError,
}) =>
  onSnapshot(
    collection(
      db,
      'artifacts',
      appId,
      'spaces',
      spaceId,
      'recommendation_feedback',
    ),
    (snapshot) => {
      const feedback = {};
      snapshot.docs.forEach((entry) => {
        const state = entry.data()?.state;
        if (isFeedbackKey(entry.id) && isFeedbackState(state)) {
          feedback[entry.id] = state;
        }
      });
      onNext(feedback);
    },
    onError,
  );

export const saveRecommendationFeedback = async ({
  db,
  appId,
  spaceId,
  key,
  state,
}) => {
  if (!db || !appId || !spaceId)
    throw new Error('Household recommendation feedback is unavailable.');
  if (!isFeedbackKey(key)) throw new Error('Invalid movie identity.');
  if (state !== null && !isFeedbackState(state))
    throw new Error('Invalid recommendation feedback state.');

  const reference = doc(
    db,
    'artifacts',
    appId,
    'spaces',
    spaceId,
    'recommendation_feedback',
    key,
  );
  if (state === null) return deleteDoc(reference);
  return setDoc(reference, { state, updatedAt: serverTimestamp() });
};
