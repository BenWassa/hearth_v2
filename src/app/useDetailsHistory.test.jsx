import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';
import useDetailsHistory from './useDetailsHistory.js';

global.IS_REACT_ACT_ENVIRONMENT = true;
let host, root, api;

const Probe = () => {
  api = useDetailsHistory();
  return null;
};

beforeEach(async () => {
  window.history.replaceState({ page: 'start' }, '');
  host = document.createElement('div');
  root = createRoot(host);
  await act(async () => root.render(<Probe />));
});

afterEach(async () => {
  await act(async () => root.unmount());
});

it('opens with a history entry and Back closes it without losing the page state', async () => {
  const before = window.history.length;
  await act(async () => api.open({ title: 'Film' }));
  expect(api.item).toEqual({ title: 'Film' });
  expect(window.history.length).toBe(before + 1);
  expect(window.history.state.page).toBe('start');
  await act(async () => {
    window.history.back();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  expect(api.item).toBeNull();
  expect(window.history.state.page).toBe('start');
});

it('closing with the button walks history back, and re-opening is not doubled', async () => {
  await act(async () => api.open({ title: 'A' }));
  await act(async () => api.open({ title: 'B' }));
  const length = window.history.length;
  expect(api.item.title).toBe('B');
  await act(async () => {
    api.close();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  expect(api.item).toBeNull();
  expect(window.history.length).toBe(length);
});
