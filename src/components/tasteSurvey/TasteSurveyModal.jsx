import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import Dialog from '../ui/Dialog.jsx';
import Face from './faces.jsx';
import {
  ANSWERS,
  BATCH_SIZE,
  getSurveyPool,
  loadSurvey,
  resetSurvey,
  saveSurvey,
  startNextBatch,
} from './tasteSurvey.js';

const answerButton =
  'group flex aspect-square flex-col items-center justify-center gap-2 rounded-2xl border border-stone-700/80 bg-stone-900 text-xs font-bold text-amber-500 transition-[transform,background-color] duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70 motion-safe:active:scale-95 active:bg-amber-950/40 aria-pressed:border-amber-500 aria-pressed:bg-amber-500 aria-pressed:text-stone-950';

const textButton =
  'inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70';

/**
 * Dev-only taste survey test: one watched film per screen, four answers.
 * Answers live in this browser only; nothing is sent or saved to the shelf.
 */
const TasteSurveyModal = ({ items, spaceId, onClose }) => {
  const pool = useMemo(() => getSurveyPool(items), [items]);
  const byId = useMemo(
    () => Object.fromEntries(pool.map((film) => [film.id, film])),
    [pool],
  );
  const [state, setState] = useState(() => {
    const saved = loadSurvey(spaceId);
    const live = saved.batch.filter((id) => byId[id]);
    return live.length === saved.batch.length && live.length
      ? saved
      : startNextBatch(saved, pool);
  });
  // The film being edited from the review screen, if any.
  const [editing, setEditing] = useState(null);

  useEffect(() => {
    saveSurvey(spaceId, state);
  }, [spaceId, state]);

  useEffect(() => {
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = original;
    };
  }, []);

  const { batch, answers, i } = state;
  const inReview = batch.length > 0 && i >= batch.length && editing === null;
  const index = editing ?? i;
  const film = byId[batch[index]];
  const remaining = pool.filter((f) => !answers[f.id]).length;

  const answer = (key) => {
    if (!film) return;
    setState((s) => ({
      ...s,
      answers: { ...s.answers, [film.id]: key },
      i: editing === null ? s.i + 1 : s.i,
    }));
    setEditing(null);
  };
  const previous = () => {
    if (editing !== null) return setEditing(null);
    setState((s) => ({ ...s, i: Math.max(0, s.i - 1) }));
  };

  useEffect(() => {
    if (inReview || !film) return undefined;
    const onKey = (event) => {
      const chosen = ANSWERS[Number(event.key) - 1];
      if (chosen) answer(chosen.key);
      if (event.key === 'ArrowLeft') previous();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const gutter = 'px-6';
  const frame =
    'flex h-full flex-col pt-[max(1.5rem,var(--safe-top))] pb-[max(1.5rem,var(--safe-bottom))]';

  let body;
  if (!batch.length) {
    body = (
      <div className={`${frame} ${gutter}`}>
        <Header onBack={onClose} title="Taste survey" />
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <p className="font-serif text-xl text-stone-100">
            {pool.length ? 'You have rated every film.' : 'Nothing to ask yet.'}
          </p>
          <p className="max-w-xs text-sm text-stone-400">
            {pool.length
              ? 'Every watched film on this shelf has an answer.'
              : 'The survey only asks about films you have watched. Mark a few as watched first.'}
          </p>
          <button
            type="button"
            onClick={onClose}
            className={`${textButton} bg-stone-800 text-stone-200`}
          >
            Close
          </button>
        </div>
      </div>
    );
  } else if (inReview) {
    body = (
      <div className={`${frame} ${gutter}`}>
        <Header onBack={onClose} title={`Set ${state.batchNo} done`} />
        <p className="mt-4 text-sm text-stone-400">
          Tap a film to change your answer.
        </p>
        <ul className="mt-4 grid min-h-0 flex-1 grid-cols-4 content-start gap-3 overflow-y-auto overscroll-contain">
          {batch.map((id, n) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => setEditing(n)}
                aria-label={`${byId[id]?.title}: ${answers[id]}. Change answer`}
                className="relative block w-full overflow-hidden rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70"
              >
                <img
                  src={byId[id]?.poster}
                  alt=""
                  className="aspect-[2/3] w-full object-cover"
                />
                <span className="absolute bottom-1 right-1 rounded-full bg-stone-950/90 p-0.5 text-amber-500">
                  <Face answer={answers[id]} className="h-5 w-5" />
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-col gap-3">
          {remaining > 0 && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setState((s) => startNextBatch(s, pool));
              }}
              className={`${textButton} min-h-14 bg-amber-500 text-base font-semibold text-stone-950 active:bg-amber-400`}
            >
              Another {Math.min(BATCH_SIZE, remaining)}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className={`${textButton} bg-stone-900 text-stone-200`}
          >
            Done for now
          </button>
          <button
            type="button"
            onClick={() => {
              resetSurvey(spaceId);
              setEditing(null);
              setState(startNextBatch(loadSurvey(spaceId), pool));
            }}
            className={`${textButton} text-stone-400`}
          >
            Reset test answers
          </button>
        </div>
      </div>
    );
  } else {
    body = (
      <div className={`${frame} ${gutter}`}>
        <Header
          onBack={onClose}
          title={`Set ${state.batchNo} · ${index + 1} of ${batch.length}`}
          onPrevious={index > 0 || editing !== null ? previous : undefined}
        />
        <div className="mt-3 flex gap-1" aria-hidden="true">
          {batch.map((id, n) => (
            <span
              key={id}
              className={`h-1 flex-1 rounded-full ${
                n < index || answers[id] ? 'bg-amber-500' : 'bg-stone-800'
              }`}
            />
          ))}
        </div>
        <div
          className="flex min-h-0 flex-1 items-end justify-center pb-4 pt-6"
          style={{ containerType: 'size' }}
        >
          <img
            src={film.poster}
            alt=""
            className="rounded-xl object-cover shadow-[0_16px_40px_rgba(0,0,0,0.7)] ring-1 ring-white/10"
            style={{
              height: 'min(100cqh, calc(100cqw * 1.45))',
              aspectRatio: '2 / 3',
            }}
          />
        </div>
        <h2
          id="taste-survey-film"
          className="mb-5 text-center font-serif text-2xl leading-tight text-stone-100"
        >
          {film.title}
        </h2>
        <div
          className="grid grid-cols-4 gap-3"
          role="group"
          aria-label={`How was ${film.title}?`}
        >
          {ANSWERS.map((a) => (
            <button
              key={a.key}
              type="button"
              aria-pressed={answers[film.id] === a.key}
              onClick={() => answer(a.key)}
              className={answerButton}
            >
              <Face answer={a.key} />
              <span className="text-stone-100 group-aria-pressed:text-stone-950">
                {a.label}
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <Dialog
      onClose={onClose}
      aria-labelledby={
        inReview || !batch.length ? undefined : 'taste-survey-film'
      }
      aria-label={inReview || !batch.length ? 'Taste survey' : undefined}
      className="fixed inset-0 z-50 overflow-hidden bg-stone-950 pl-safe-l pr-safe-r lg:left-1/2 lg:max-w-md lg:-translate-x-1/2"
    >
      {body}
    </Dialog>
  );
};

const Header = ({ onBack, title, onPrevious }) => (
  <div className="flex items-center justify-between">
    <button
      type="button"
      onClick={onBack}
      aria-label="Close survey"
      className="-ml-3 inline-flex h-11 w-11 items-center justify-center rounded-full text-stone-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70"
    >
      <ArrowLeft className="h-5 w-5" />
    </button>
    <p className="text-label font-bold uppercase tracking-widest text-stone-400">
      {title}
    </p>
    {onPrevious ? (
      <button
        type="button"
        onClick={onPrevious}
        className="-mr-3 min-h-11 px-3 text-sm text-stone-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70"
      >
        Previous
      </button>
    ) : (
      <span className="w-11" />
    )}
  </div>
);

export default TasteSurveyModal;
