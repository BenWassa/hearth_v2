import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { CURATED_PACKS } from '../config/curatedPacks.js';
import TonightView from './TonightView.jsx';
import CuratedPackPage from './CuratedPackPage.jsx';
import { useViewHistory } from '../app/useViewHistory.js';

vi.mock('./components/tonight/HeroCarousel.jsx', () => ({
  default: () => null,
}));
vi.mock('./components/tonight/SuggestionSection.jsx', () => ({
  default: () => null,
}));
vi.mock('./components/tonight/TonightHeaderMenu.jsx', () => ({
  default: () => null,
}));
vi.mock('./components/tonight/BottomNav.jsx', () => ({ default: () => null }));
vi.mock('../components/directors/DepthCarousel.jsx', () => ({
  default: () => null,
}));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  vi.unstubAllEnvs();
  window.history.replaceState(null, '', '/');
});
const click = async (node) =>
  act(async () => {
    node.focus();
    node.click();
  });
const travel = async (direction) =>
  act(async () => {
    await new Promise((resolve) => {
      window.addEventListener('popstate', resolve, { once: true });
      window.history[direction]();
    });
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });
const mount = async (preview = true, restore = false) => {
  if (!restore)
    window.history.replaceState(null, '', preview ? '/' : '/?curatedPreview=0');
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  function Harness() {
    const { view } = useViewHistory('tonight');
    return (
      <div data-view={view}>
        <TonightView items={[]} />
      </div>
    );
  }
  await act(async () => root.render(<Harness />));
  return {
    host,
    close: async () => {
      await act(async () => root.unmount());
      host.remove();
    },
  };
};

it('shows a pack with an empty library, closes via real Back and restores scroll/focus, supports Forward', async () => {
  const { host, close } = await mount();
  try {
    const tile = host.querySelector('[data-curated-pack]');
    expect(tile).not.toBeNull();
    const scroller = host.querySelector('.overflow-y-auto');
    scroller.scrollTop = 240;
    await click(tile);
    expect(
      host.querySelector('#curated-pack-heading').getAttribute('aria-label'),
    ).toBe('Black Comedy Excellence');
    expect(document.activeElement).toBe(
      host.querySelector('#curated-pack-heading'),
    );
    expect(
      [...host.querySelectorAll('#curated-pack-heading span')].map(
        (word) => word.textContent,
      ),
    ).toEqual(['Black', 'Comedy', 'Excellence']);
    expect(host.querySelector('#curated-all-heading')).toBeNull();
    // Only optional pack artwork may appear; no provider film posters yet.
    const imageSources = [
      ...host.querySelectorAll('[data-curated-scroller] img'),
    ].map((image) => image.getAttribute('src'));
    expect(
      imageSources.every((src) =>
        src.startsWith('/assets/packs/black-comedy-excellence/'),
      ),
    ).toBe(true);
    // The banner shows each chapter's first two films; the grid lists the rest.
    expect(
      host.querySelectorAll('[aria-labelledby^="chapter-"] li'),
    ).toHaveLength(
      CURATED_PACKS.find(
        (entry) => entry.id === 'black-comedy-excellence',
      ).chapters.reduce((n, c) => n + Math.max(0, c.films.length - 2), 0),
    );
    const story = host.querySelector('[data-curated-scroller]');
    const [hero, ...chapters] = story.querySelectorAll('section');
    expect(hero.querySelector('h1')).toBe(document.activeElement);
    expect(hero.dataset.active).toBe('true');
    expect(
      hero
        .querySelector('.curated-scroll-cue')
        .classList.contains('motion-reduce:hidden'),
    ).toBe(true);
    const pack = CURATED_PACKS.find(
      (entry) => entry.id === 'black-comedy-excellence',
    );
    expect(chapters[0].querySelector('h2').textContent).toBe(
      'Roots & Early Voices',
    );
    expect(chapters).toHaveLength(pack.chapters.length);
    for (const [index, chapter] of pack.chapters.entries()) {
      const section = chapters[index];
      const heading = section.querySelector('h2');
      expect(section.getAttribute('aria-labelledby')).toBe(heading.id);
      expect(heading.textContent).toBe(chapter.title);
      expect(section.querySelector('p')).toBeNull();
      expect(section.querySelector('ul').ariaLabel).toBe(
        `${chapter.title} films`,
      );
      expect(
        section.querySelector('[data-reveal="fade"] img').getAttribute('src'),
      ).toBe(chapter.art);
    }
    expect(story.textContent).not.toMatch(
      /Start here|Explore by theme|Back to themes/,
    );
    expect(story.querySelector('nav')).toBeNull();
    expect(window.history.state.__hearthNavigation).toEqual({
      view: 'tonight',
      depth: 1,
    });
    expect(host.querySelector('[data-view]').dataset.view).toBe('tonight');
    await travel('back');
    expect(host.querySelector('#curated-pack-heading')).toBeNull();
    expect(scroller.scrollTop).toBe(240);
    expect(document.activeElement).toBe(tile);
    expect(window.history.state.__hearthNavigation.depth).toBe(0);
    await travel('forward');
    expect(host.querySelector('#curated-pack-heading')).not.toBeNull();
    await click(host.querySelector('[aria-label="Close collection"]'));
    // Close follows the same asynchronous browser stack.
    await act(async () => new Promise((resolve) => setTimeout(resolve, 40)));
    expect(host.querySelector('#curated-pack-heading')).toBeNull();
    expect(window.history.state.__hearthNavigation.depth).toBe(0);
  } finally {
    await close();
  }
});

it('keeps the Collections index mounted behind a pack and returns to its tile', async () => {
  const { host, close } = await mount();
  try {
    await click(host.querySelector('[data-all-collections]'));
    const index = host.querySelector('[aria-labelledby="collections-heading"]');
    const scroller = index.querySelector('.overflow-y-auto');
    scroller.scrollTop = 64;
    const tile = index.querySelector('[data-curated-pack]');
    expect(index.textContent).toContain('Curated collections');
    expect(index.textContent).toContain('Sagas');
    await click(tile);
    expect(index.hasAttribute('inert')).toBe(true);
    await travel('back');
    expect(index.hasAttribute('inert')).toBe(false);
    expect(scroller.scrollTop).toBe(64);
    expect(document.activeElement).toBe(tile);
    expect(window.history.state.__hearthNavigation.depth).toBe(1);
    await travel('back');
    expect(host.querySelector('#collections-heading')).toBeNull();
    expect(window.history.state.__hearthNavigation.depth).toBe(0);
  } finally {
    await close();
  }
});

it('restores Directors from the index on Forward and reload', async () => {
  let page = await mount();
  const heading = () => page.host.querySelector('#directors-page-heading');
  try {
    await click(page.host.querySelector('[data-all-collections]'));
    await click(page.host.querySelector('[data-directors-index]'));
    await act(async () => vi.dynamicImportSettled());
    expect(heading()).not.toBeNull();
    expect(window.history.state.__hearthNavigation.depth).toBe(2);
    await travel('back');
    expect(heading()).toBeNull();
    expect(page.host.querySelector('#collections-heading').textContent).toBe(
      'Collections',
    );
    await travel('forward');
    expect(heading()).not.toBeNull();
    expect(window.history.state.__hearthNavigation.depth).toBe(2);

    await page.close();
    page = await mount(true, true);
    expect(heading()).not.toBeNull();
    expect(window.history.state.__hearthNavigation.depth).toBe(2);
    await travel('back');
    expect(heading()).toBeNull();
    expect(page.host.querySelector('#collections-heading').textContent).toBe(
      'Collections',
    );
    await travel('back');
    expect(page.host.querySelector('#collections-heading')).toBeNull();
    expect(window.history.state.__hearthNavigation.depth).toBe(0);
  } finally {
    await page.close();
  }
});

it('does not expose draft packs without an explicit dev preview', async () => {
  const { host, close } = await mount(false);
  try {
    expect(host.querySelector('[data-curated-pack]')).toBeNull();
  } finally {
    await close();
  }
});

it('keeps draft content out of production even with the preview query', async () => {
  vi.stubEnv('DEV', false);
  const { host, close } = await mount(true);
  try {
    expect(host.querySelector('[data-curated-pack]')).toBeNull();
  } finally {
    await close();
  }
});

it('opens shared details for both chapter banner posters', async () => {
  const pack = CURATED_PACKS.find(
    (entry) => entry.id === 'black-comedy-excellence',
  );
  const items = pack.chapters[0].films.slice(0, 2).map((film) => ({
    id: film.id,
    provider: 'tmdb',
    providerId: String(film.tmdbId),
    type: 'movie',
  }));
  const onOpenItem = vi.fn();
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <CuratedPackPage
          pack={pack}
          items={items}
          onOpenItem={onOpenItem}
          onClose={vi.fn()}
        />,
      ),
    );
    const posters = host.querySelectorAll('button[data-reveal="poster"]');
    await click(posters[0]);
    await click(posters[1]);
    expect(onOpenItem.mock.calls).toEqual([[items[0]], [items[1]]]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
