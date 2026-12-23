import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import catalog from '../../config/directorEssentials.json';
import DirectorFinder from './DirectorFinder.jsx';

global.IS_REACT_ACT_ENVIRONMENT = true;
const { directors } = catalog;
let host, root, onPick, onClose;

beforeEach(async () => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  onPick = vi.fn();
  onClose = vi.fn();
  await act(async () =>
    root.render(
      <DirectorFinder
        directors={directors}
        onPick={onPick}
        onClose={onClose}
      />,
    ),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

const names = () =>
  [...host.querySelectorAll('li button')].map((b) => b.textContent);

it('lists every director A to Z by surname, not in ranking order', () => {
  expect(names()).toHaveLength(directors.length);
  expect(names().slice(0, 3)).toEqual([
    'Ingmar Bergman',
    'Bong Joon-ho',
    'Francis Ford Coppola',
  ]);
});

it('narrows by the start of a word and reports the wheel position of a pick', async () => {
  const input = host.querySelector('input');
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    ).set.call(input, 'co');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(names()).toEqual(['Francis Ford Coppola']);
  await act(async () => host.querySelector('li button').click());
  expect(onPick).toHaveBeenCalledWith(
    directors.findIndex((d) => d.name === 'Francis Ford Coppola'),
  );
});
