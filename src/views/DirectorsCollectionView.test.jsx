import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import DirectorsCollectionView from './DirectorsCollectionView.jsx';
import catalog from '../config/directorEssentials.json';
import { getMediaDetails } from '../services/mediaApi/client.js';
vi.mock('../services/mediaApi/client.js', () => ({ getMediaDetails: vi.fn() }));
vi.mock('embla-carousel-react', () =>
  import('../components/directors/__fixtures__/fakeEmbla.js'),
);
global.IS_REACT_ACT_ENVIRONMENT = true;
const director = catalog.directors[0];
const first = director.films[0];
let root, host;
const carousel = () => host.querySelector('[aria-roledescription="carousel"]');
beforeEach(() => {
  window.history.replaceState({}, '');
  getMediaDetails.mockImplementation(async ({ providerId }) => ({
    provider: 'tmdb',
    providerId,
    type: 'movie',
    title: 'Verified film',
  }));
});
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  vi.clearAllMocks();
});
const mount = async (props) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<DirectorsCollectionView {...props} />));
};
const click = async (el) => {
  expect(el).toBeTruthy();
  await act(async () => el.click());
};
const button = (text) =>
  [...host.querySelectorAll('button')].find((el) =>
    el.textContent.includes(text),
  );
// In the carousel a side card first spins to the front; tapping the front card opens it.
const openCard = async (id) => {
  const card = () => host.querySelector(`[data-director-card="${id}"]`);
  if (card().tabIndex !== 0) await click(card());
  await click(card());
};
const open = async () => openCard(director.id);
const section = (name) => host.querySelector(`section[aria-label="${name}"]`);
const owned = (film, status = 'watched') => ({
  type: 'movie',
  source: { provider: 'tmdb', providerId: String(film.tmdbId) },
  userState: { status },
});
const pop = async (state) =>
  act(async () => {
    window.history.replaceState(state, '');
    window.dispatchEvent(new PopStateEvent('popstate', { state }));
  });
it('shows exactly the approved fifteen in an accessible swipeable directory without writes', async () => {
  const onAddItem = vi.fn();
  await mount({ onAddItem });
  expect(
    [...host.querySelectorAll('[data-director-card]')].map(
      (el) => el.dataset.directorCard,
    ),
  ).toEqual(catalog.directors.map((d) => d.id));
  expect(host.textContent).not.toMatch(/Campion|Anderson|Spike Lee/);
  const cards = host.querySelectorAll('[data-director-card]');
  cards[0].focus();
  await act(async () =>
    cards[0].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    ),
  );
  expect(document.activeElement).toBe(cards[1]);
  // The wheel only warms the first three films of the directors around the
  // front card (here the last, first, second, and one ahead of the move).
  const n = catalog.directors.length;
  const warmed = [n - 1, 0, 1, 2, 3].flatMap((index) =>
    catalog.directors[index].films.slice(0, 3).map((f) => String(f.tmdbId)),
  );
  const asked = getMediaDetails.mock.calls.map(
    ([{ providerId }]) => providerId,
  );
  expect(asked.every((id) => warmed.includes(id))).toBe(true);
  expect(new Set(asked).size).toBe(asked.length);
  expect(onAddItem).not.toHaveBeenCalled();
});
it('shows the carousel as the only directory, with no dots', async () => {
  await mount();
  expect(carousel()).toBeTruthy();
  expect(host.querySelectorAll('h1')).toHaveLength(1);
  expect(document.activeElement).toBe(host.querySelector('h1'));
  expect(host.textContent).not.toMatch(
    /Curated collection|Explore filmmakers|12 profiles/,
  );
  expect(host.querySelector('footer')).toBeNull();
  expect(button('Carousel (trial)')).toBeUndefined();
  expect(host.querySelector('[aria-label="Choose a director"]')).toBeNull();
  expect(host.querySelectorAll('[data-director-card]')).toHaveLength(15);
});

it('restores the opened director to the front on Back', async () => {
  await mount();

  const directoryState = window.history.state;
  const entry = catalog.directors[1];
  const opener = () =>
    carousel().querySelector(`[data-director-card="${entry.id}"]`);
  await openCard(entry.id);
  expect(host.querySelector('h2').textContent).toBe(entry.name);

  await pop(directoryState);
  await act(
    async () => new Promise((resolve) => requestAnimationFrame(resolve)),
  );
  expect(opener().tabIndex).toBe(0);
  expect(document.activeElement).toBe(opener());
});

it('skips watched films, caps Watch Next at three, and preserves fixed ranks through View all and household changes', async () => {
  await mount({ items: [owned(first)] });
  await open();
  expect(
    [...section('Watch Next').querySelectorAll('button')].map(
      (el) => el.textContent,
    ),
  ).toEqual(director.films.slice(1, 4).map((f) => `${f.title}${f.year}`));
  expect(section('Essentials').querySelectorAll('li')).toHaveLength(5);
  await click(button('View all'));
  const titles = () =>
    [...section('Essentials').querySelectorAll('li')].map(
      (el) => el.querySelector('button').textContent,
    );
  director.films.forEach((f, i) =>
    expect(titles()[i]).toContain(
      `${f.rank}${f.rank <= 3 ? ', signature film' : ''}${f.title}${f.year}`,
    ),
  );
  await act(async () =>
    root.render(
      <DirectorsCollectionView items={director.films.map((f) => owned(f))} />,
    ),
  );
  expect(section('Watch Next')).toBeNull();
  expect(titles()).toHaveLength(director.films.length);
  await click(button('Show fewer'));
  expect(section('Essentials').querySelectorAll('li')).toHaveLength(5);
});
it('shows fewer available Watch Next choices and includes absent films without claiming unseen', async () => {
  await mount({ items: director.films.slice(0, -1).map((f) => owned(f)) });
  await open();
  expect(section('Watch Next').querySelectorAll('button')).toHaveLength(1);
  expect(section('Watch Next').textContent).toContain("haven't watched");
});
it('renders text scores, null fallback, dates and attribution', async () => {
  await mount();
  const d = catalog.directors.find((d) =>
    d.films.some((f) => f.rt.tomatometer == null || f.imdb.rating == null),
  );
  await openCard(d.id);
  if (button('View all')) await click(button('View all'));
  expect(section('Essentials').textContent).toContain('n/a');
  expect(section('Essentials').textContent).toMatch(
    /IMDb [^,]+, Rotten Tomatoes/,
  );
  expect(host.textContent).toContain(
    'Scores from IMDb and Rotten Tomatoes, read 13 Nov 2026',
  );
  expect(host.textContent).not.toContain('This product uses the TMDB API');
  expect(host.querySelector('img[alt="TMDB"]')).toBeNull();
});
it('keeps the signature licence where attribution is required', async () => {
  await mount();
  await openCard('ingmar-bergman');
  const footer = host.querySelector('footer');
  expect(footer.textContent).toContain('CC BY-SA 3.0, via Wikimedia Commons');
  expect(footer.querySelector('a').textContent).toBe('Excreto');
});
it('opens a nested modal, Escape closes only it, returns focus and retains profile scroll', async () => {
  await mount();
  await open();
  const state = window.history.state;
  const scroller = host.querySelector('.overflow-y-auto');
  scroller.scrollTop = 123;
  const opener = section('Essentials').querySelector('button');
  await click(opener);
  expect(host.querySelectorAll('[role="dialog"]')).toHaveLength(2);
  const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
  await act(async () =>
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    ),
  );
  expect(back).toHaveBeenCalledTimes(1);
  back.mockRestore();
  await pop(state);
  expect(host.querySelectorAll('[role="dialog"]')).toHaveLength(1);
  expect(document.activeElement).toBe(opener);
  expect(scroller.scrollTop).toBe(123);
});
it.each(['added', 'exists', 'restored', 'removed', undefined])(
  'adds explicitly with exact identity and reports %s honestly',
  async (status) => {
    const onAddItem = vi.fn().mockResolvedValue({ status });
    await mount({ onAddItem });
    await open();
    await click(section('Essentials').querySelector('button'));
    expect(onAddItem).not.toHaveBeenCalled();
    await click(button('Add to shelf'));
    expect(onAddItem).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        source: expect.objectContaining({
          provider: 'tmdb',
          providerId: String(first.tmdbId),
        }),
      }),
      { allowRestore: false },
    );
    const messages = {
      added: 'Added to your shared shelf.',
      exists: 'Already on your shared shelf.',
      restored: 'Restored to your shared shelf.',
      removed: 'This title is in Recently removed.',
      undefined: 'Could not confirm the save.',
    };
    expect(host.textContent).toContain(messages[status]);
  },
);
it.each(['owned', 'removed', 'mismatch', 'failure'])(
  'guards Add for %s',
  async (scenario) => {
    if (scenario === 'mismatch')
      getMediaDetails.mockResolvedValue({
        provider: 'tmdb',
        providerId: 'wrong',
      });
    if (scenario === 'failure')
      getMediaDetails.mockRejectedValue(new Error('offline'));
    const onAddItem = vi.fn();
    await mount({
      onAddItem,
      items: scenario === 'owned' ? [owned(first)] : [],
      removedItems: scenario === 'removed' ? [owned(first)] : [],
    });
    await open();
    await click(section('Essentials').querySelector('button'));
    expect(button('Add to shelf')).toBeUndefined();
    expect(onAddItem).not.toHaveBeenCalled();
  },
);
it('applies the warm monochrome filter only to the directory portrait', async () => {
  await mount();
  const portrait = () =>
    host.querySelector(`img[src$="/${director.id}/portrait.webp"]`);
  const loadPortrait = () =>
    act(async () => portrait().dispatchEvent(new Event('load')));

  await loadPortrait();
  expect(portrait().classList.contains('hidden')).toBe(false);
  expect(portrait().style.filter).toBe(
    'grayscale(1) sepia(0.32) contrast(1.1) brightness(0.92)',
  );

  await open();
  await loadPortrait();
  expect(portrait().classList.contains('hidden')).toBe(false);
  expect(portrait().style.filter).toBe('');
  expect(portrait().style.maskImage).toContain('linear-gradient');
});

it('falls back gracefully when optional portrait/signature fail', async () => {
  await mount();
  await open();
  const images = [...host.querySelectorAll('img')].filter((el) =>
    el.src.includes('/directors/'),
  );
  await act(async () =>
    images.forEach((el) => el.dispatchEvent(new Event('error'))),
  );
  expect(host.querySelector('h2').textContent).toBe(director.name);
  expect(host.querySelector('img[src$="portrait.webp"]')).toBeNull();
  expect(host.querySelector('img[src$="signature.svg"]')).toBeNull();
});

it('restores directory focus and scroll position after profile Back', async () => {
  await mount();
  const directoryState = window.history.state;
  const card = host.querySelector(`[data-director-card="${director.id}"]`);
  host.querySelector('.overflow-y-auto').scrollTop = 50;
  await click(card);
  const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
  await click(host.querySelector('button[aria-label="Close director"]'));
  expect(back).toHaveBeenCalledOnce();
  back.mockRestore();
  await pop(directoryState);
  await act(
    async () => new Promise((resolve) => requestAnimationFrame(resolve)),
  );
  const restored = host.querySelector(`[data-director-card="${director.id}"]`);
  expect(document.activeElement).toBe(restored);
  expect(host.querySelector('.overflow-y-auto').scrollTop).toBe(50);
});

it('pushes one directory history entry under StrictMode and closes on directory Back', async () => {
  const onClose = vi.fn();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  const push = vi.spyOn(window.history, 'pushState');
  const baseline = window.history.state;
  await act(async () =>
    root.render(
      <React.StrictMode>
        <DirectorsCollectionView onClose={onClose} />
      </React.StrictMode>,
    ),
  );
  expect(push).toHaveBeenCalledOnce();
  push.mockRestore();
  await pop(baseline);
  expect(onClose).toHaveBeenCalledOnce();
});

it.each(catalog.directors.filter((entry) => entry.films.length < 10))(
  'uses the true essentials count for $name',
  async (entry) => {
    await mount();
    await openCard(entry.id);
    expect(section('Essentials')).toBeTruthy();
    expect(button(`View all ${entry.films.length}`)).toBeTruthy();
    await click(button('View all'));
    expect(section('Essentials').querySelectorAll('li')).toHaveLength(
      entry.films.length,
    );
  },
);

it('clamps Watch Next titles while retaining their full text and accessible names', async () => {
  await mount();
  const entry = catalog.directors.find((entry) =>
    entry.name.includes('Kubrick'),
  );
  await openCard(entry.id);
  for (const tile of section('Watch Next').querySelectorAll('button')) {
    const title = tile.querySelector('[title]');
    expect(title.classList.contains('line-clamp-3')).toBe(true);
    expect(title.title).toBe(title.textContent);
    expect(tile.textContent).toContain(title.title);
  }
});

it('retries failed details without adding and removes a broken modal poster', async () => {
  const onAddItem = vi.fn();
  await mount({ onAddItem });
  await open();
  getMediaDetails.mockRejectedValue(new Error('offline'));
  await click(section('Essentials').querySelector('button'));
  expect(host.querySelector('[role="alert"]')).toBeTruthy();
  getMediaDetails.mockClear();
  getMediaDetails.mockImplementation(async ({ providerId }) => ({
    provider: 'tmdb',
    providerId,
    type: 'movie',
    posterUrl: '/broken-modal',
    overview: 'Recovered synopsis',
  }));
  await click(button('Try again'));
  expect(getMediaDetails).toHaveBeenCalledTimes(1);
  expect(host.textContent).toContain('Recovered synopsis');
  const poster = host.querySelector('img[src="/broken-modal"]');
  await act(async () => poster.dispatchEvent(new Event('error')));
  expect(poster.isConnected).toBe(false);
  expect(onAddItem).not.toHaveBeenCalled();
});

it('fades the rest first, then morphs only the tapped photo, name and signature', async () => {
  await mount();
  const card = host.querySelector(`[data-director-card="${director.id}"]`);
  const part = (root, name) =>
    root.querySelector(`[data-director-part="${name}"]`);
  const html = document.documentElement;
  const start = vi.fn((update) => {
    expect(html.dataset.directorMorph).toBe('open');
    expect(part(card, 'portrait').style.viewTransitionName).toBe(
      'director-portrait',
    );
    expect(part(card, 'name').style.viewTransitionName).toBe('director-name');
    update();
    const hero = host.querySelector('[data-director-hero]');
    expect(part(hero, 'portrait').style.viewTransitionName).toBe(
      'director-portrait',
    );
    expect(part(hero, 'name').style.viewTransitionName).toBe('director-name');
    return { finished: Promise.resolve(), skipTransition: vi.fn() };
  });
  document.startViewTransition = start;
  try {
    await open();
    // Step one: only the tapped card stays while the rest fades.
    expect(start).not.toHaveBeenCalled();
    expect(html.dataset.directorStage).toBe('focus');
    expect(card.hasAttribute('data-director-focused')).toBe(true);
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    expect(start).toHaveBeenCalledOnce();
    expect(html.dataset.directorStage).toBeUndefined();
    expect(html.dataset.directorMorph).toBeUndefined();
    const hero = host.querySelector('[data-director-hero]');
    expect(part(hero, 'portrait').style.viewTransitionName).toBe('');
    expect(part(hero, 'name').style.viewTransitionName).toBe('');
  } finally {
    delete document.startViewTransition;
  }
});

it('skips the cover on tap and keeps it dismissed on Back', async () => {
  const cancel = vi.fn();
  const original = Element.prototype.animate;
  Element.prototype.animate = () => ({ cancel });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 390, 844),
  );
  try {
    await mount();
    const directory = window.history.state;
    const splash = () => host.querySelector('img[src$="/splash.webp"]');
    await click(splash());
    expect(cancel).toHaveBeenCalled();
    expect(splash()).toBeNull();
    expect(carousel()).toBeTruthy();
    await open();
    await pop(directory);
    expect(carousel()).toBeTruthy();
    expect(splash()).toBeNull();
  } finally {
    if (original) Element.prototype.animate = original;
    else delete Element.prototype.animate;
    vi.restoreAllMocks();
  }
});
