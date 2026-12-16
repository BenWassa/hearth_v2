import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import { PlusBadge } from './PlusBadge.jsx';

it('labels the off-shelf marker and positions it at the bottom right of a poster', () => {
  const poster = document.createElement('div');
  poster.className = 'relative';
  const root = createRoot(poster);
  try {
    act(() => root.render(<PlusBadge />));
    const badge = poster.querySelector('[role="img"]');
    expect(badge?.getAttribute('aria-label')).toBe('Not on your shelf');
    expect([...badge.classList]).toEqual(
      expect.arrayContaining([
        'absolute',
        'bottom-2',
        'right-2',
        'h-6',
        'w-6',
        'rounded-full',
      ]),
    );
  } finally {
    act(() => root.unmount());
  }
});
