import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { vi } from 'vitest';
import TasteSurveyModal from './TasteSurveyModal.jsx';
import { getSurveyPool } from './tasteSurvey.js';

const film = (n, over = {}) => ({
  id: `m${n}`,
  type: 'movie',
  status: 'watched',
  title: `Film ${n}`,
  poster: `https://image.tmdb.org/t/p/w342/p${n}.jpg`,
  source: { provider: 'tmdb', providerId: String(n) },
  ...over,
});

const items = [
  ...Array.from({ length: 10 }, (_, n) => film(n + 1)),
  film(20, { status: 'unwatched' }),
  film(21, { type: 'tv' }),
  film(22, { poster: '' }),
];

let container;
let root;
const render = async (onClose = () => {}) => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () =>
    root.render(
      <TasteSurveyModal items={items} spaceId="s1" onClose={onClose} />,
    ),
  );
};
const answerBy = async (label) =>
  act(async () =>
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent === label)
      .click(),
  );

beforeAll(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
});
beforeEach(() => localStorage.clear());
afterEach(async () => {
  if (root) await act(async () => root.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
});

describe('taste survey pool', () => {
  it('only asks about watched feature films with a cover', () => {
    expect(getSurveyPool(items)).toHaveLength(10);
  });
});

describe('TasteSurveyModal', () => {
  it('shows four one-word answers worst to best, with no subtitle', async () => {
    await render();
    const labels = [...document.querySelectorAll('[role="group"] button')].map(
      (b) => b.textContent,
    );
    expect(labels).toEqual(['Bad', 'Okay', 'Good', 'Amazing']);
    expect(document.body.textContent).toContain('Set 1 · 1 of 8');
    expect(document.body.textContent).not.toMatch(/\b(19|20)\d\d\b/);
  });

  it('reviews after eight, then offers another set of the remaining films', async () => {
    await render();
    for (let n = 0; n < 8; n += 1) await answerBy('Amazing');
    expect(document.body.textContent).toContain('Set 1 done');
    expect(document.body.textContent).toContain('Another 2');
    await act(async () =>
      [...document.querySelectorAll('button')]
        .find((b) => b.textContent === 'Another 2')
        .click(),
    );
    expect(document.body.textContent).toContain('Set 2 · 1 of 2');
  });

  it('resumes where you left off', async () => {
    await render();
    await answerBy('Good');
    await answerBy('Bad');
    await act(async () => root.unmount());
    container.remove();
    await render();
    expect(document.body.textContent).toContain('Set 1 · 3 of 8');
  });

  it('closes from the back arrow and says so when nothing is watched', async () => {
    const onClose = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () =>
      root.render(
        <TasteSurveyModal items={[]} spaceId="s2" onClose={onClose} />,
      ),
    );
    expect(document.body.textContent).toContain('Nothing to ask yet.');
    await act(async () =>
      document.querySelector('[aria-label="Close survey"]').click(),
    );
    expect(onClose).toHaveBeenCalled();
  });
});
