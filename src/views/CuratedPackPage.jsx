import React, { useEffect, useMemo, useRef, useState } from 'react';
import Dialog from '../components/ui/Dialog.jsx';
import { ChevronDown, X } from 'lucide-react';
import IconButton from '../components/ui/IconButton.jsx';
import FilmRail from '../components/curated/FilmRail.jsx';
import FilmPreview from '../components/curated/FilmPreview.jsx';
import PackArt from '../components/curated/PackArt.jsx';
import { loadFilms } from '../components/curated/filmMedia.js';
import './CuratedPackPage.css';

function ChapterArt({ chapter, onOpen }) {
  const panel = useRef(null);
  const [posters, setPosters] = useState([]);

  useEffect(() => {
    if (!window.IntersectionObserver) return undefined;
    const node = panel.current;
    let active = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        loadFilms(chapter.films.slice(0, 2)).then((data) => {
          if (active) setPosters(data);
        });
      },
      {
        root: node.closest('[data-curated-scroller]'),
        rootMargin: '400px 0px',
      },
    );
    observer.observe(node);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [chapter.films]);

  return (
    <div ref={panel} className="relative aspect-video w-full">
      <div
        data-reveal="fade"
        aria-hidden="true"
        className="absolute inset-0 overflow-hidden rounded-md bg-stone-900"
      >
        <PackArt src={chapter.art} className="h-full w-full object-cover" />
      </div>
      {chapter.films.slice(0, 2).map((film, index) => (
        <div
          key={film.id}
          className={`absolute w-[24%] ${
            index === 0
              ? 'left-[4%] top-[16%] -rotate-[8deg]'
              : 'left-[20%] top-[20%] rotate-[6deg]'
          }`}
        >
          <button
            type="button"
            data-reveal="poster"
            aria-label={`${film.title} (${film.year})`}
            onClick={(event) => onOpen(film, event.currentTarget)}
            className="block aspect-[2/3] w-full overflow-hidden rounded-sm bg-stone-800 shadow-lg shadow-stone-950/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
          >
            <PackArt
              src={posters[index]?.posterUrl}
              className="h-full w-full object-cover"
            />
          </button>
        </div>
      ))}
    </div>
  );
}

function useStorySections(scroller) {
  const [story, setStory] = useState({
    active: 'hero',
    revealed: new Set(['hero']),
  });

  const activate = (id) => {
    setStory((previous) => {
      if (previous.active === id) return previous;
      return { active: id, revealed: new Set(previous.revealed).add(id) };
    });
  };
  // Start the reveal while the section is still sliding in, not after it lands.
  const reveal = (id) => {
    setStory((previous) => {
      if (previous.revealed.has(id)) return previous;
      return { ...previous, revealed: new Set(previous.revealed).add(id) };
    });
  };

  useEffect(() => {
    if (!window.IntersectionObserver) return undefined;
    const root = scroller.current;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          // A tall chapter can fill the screen without ever being 60% visible.
          const coverage =
            entry.rootBounds?.height && entry.intersectionRect
              ? entry.intersectionRect.height / entry.rootBounds.height
              : 0;
          const shown = Math.max(entry.intersectionRatio, coverage);
          if (shown >= 0.6) activate(entry.target.dataset.section);
          else if (shown >= 0.3) reveal(entry.target.dataset.section);
        }
      },
      { root, threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6] },
    );
    for (const section of root.children) observer.observe(section);
    return () => observer.disconnect();
  }, [scroller]);

  return (id) => ({
    'data-section': id,
    'data-active': story.active === id || !window.IntersectionObserver,
    'data-revealed': story.revealed.has(id) || !window.IntersectionObserver,
    onFocus: (event) => {
      if (story.active === id) return;
      activate(id);
      const section = event.currentTarget;
      if (section.offsetHeight <= scroller.current.clientHeight) {
        section.scrollIntoView?.({ block: 'start' });
      } else {
        event.target.scrollIntoView?.({ block: 'nearest' });
      }
    },
  });
}

const sectionClass =
  'relative isolate min-h-[100svh] snap-start [scroll-snap-stop:always]';

const SlotPlaceholder = ({ label, className = '' }) => (
  <div
    aria-hidden="true"
    className={`flex items-center justify-center border border-dashed border-stone-700 text-center text-xs text-stone-500 ${className}`}
  >
    {label}
  </div>
);

export default function CuratedPackPage({
  pack,
  onClose,
  items,
  removedItems,
  onAddItem,
  onOpenItem,
  onOpenRemoved,
}) {
  const [activeFilm, setActiveFilm] = useState(null);
  const [showBackScrim, setShowBackScrim] = useState(false);
  const heroEnd = useRef(null);
  const pendingBack = useRef(false);
  const films = useMemo(() => {
    const byId = new Map();
    for (const chapter of pack.chapters) {
      for (const film of chapter.films) {
        if (!byId.has(film.id)) byId.set(film.id, film);
      }
    }
    return byId;
  }, [pack.chapters]);
  // Stable arrays: the grid restarts its loader when its films change identity.
  const gridFilms = useMemo(
    () => new Map(pack.chapters.map((c) => [c.id, c.films.slice(2)])),
    [pack.chapters],
  );
  useEffect(() => {
    const onPop = (event) => {
      pendingBack.current = false;
      const id = event.state?.__hearthCuratedFilm;
      setActiveFilm(films.get(id) || null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [films]);
  const openFilm = (film, opener) => {
    if (pendingBack.current) return;
    opener.focus({ preventScroll: true });
    window.history.pushState(
      { ...window.history.state, __hearthCuratedFilm: film.id },
      '',
    );
    setActiveFilm(film);
  };
  const closeFilm = () => {
    if (pendingBack.current) return;
    pendingBack.current = true;
    window.history.back();
  };
  const heading = useRef(null);
  const scroller = useRef(null);
  const sectionProps = useStorySections(scroller);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    if (!window.IntersectionObserver) return undefined;
    const marker = heroEnd.current;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.rootBounds) {
          setShowBackScrim(
            entry.boundingClientRect.bottom < entry.rootBounds.top,
          );
        }
      },
      { root: scroller.current },
    );
    observer.observe(marker);
    return () => observer.disconnect();
  }, []);
  return (
    <Dialog
      onClose={onClose}
      aria-labelledby="curated-pack-heading"
      className="fixed inset-0 z-50 mx-auto flex max-w-md flex-col bg-stone-950"
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 z-10 h-[calc(var(--safe-top)+4.5rem)] bg-gradient-to-b from-stone-950 via-stone-950/90 to-transparent transition-opacity motion-reduce:transition-none ${
          showBackScrim ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <IconButton
        label="Close collection"
        onClick={onClose}
        className="absolute right-[calc(1rem+var(--safe-right))] top-[max(1rem,calc(var(--safe-top)+0.5rem))] z-20 size-11 bg-stone-950/75 text-stone-100 ring-1 ring-stone-100/15 backdrop-blur"
      >
        <X className="h-5 w-5" aria-hidden="true" />
      </IconButton>
      <div
        ref={scroller}
        data-curated-scroller
        className="min-h-0 flex-1 snap-y snap-mandatory overflow-y-auto overflow-x-hidden overscroll-contain"
      >
        <section
          {...sectionProps('hero')}
          aria-labelledby="curated-pack-heading"
          className={`${sectionClass} flex flex-col justify-start overflow-hidden bg-stone-950 px-4 pb-[calc(var(--safe-bottom)+1.5rem)]`}
        >
          <span
            ref={heroEnd}
            aria-hidden="true"
            className="pointer-events-none absolute bottom-20 left-0 top-0 w-px"
          />
          <div
            data-reveal="art"
            className="relative -mx-4 aspect-square shrink-0"
          >
            <PackArt
              src={pack.art?.hero}
              className="absolute inset-0 h-full w-full object-cover object-[82%_center]"
              placeholder={
                pack.status === 'draft' ? (
                  <SlotPlaceholder
                    label="Hero artwork 1600×900"
                    className="absolute inset-y-4 right-4 w-1/3"
                  />
                ) : null
              }
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-stone-950 via-stone-950/60 to-transparent"
            />
          </div>
          <div data-reveal="title" className="relative -mt-20 w-full">
            <h1
              id="curated-pack-heading"
              ref={heading}
              tabIndex={-1}
              aria-label={pack.title}
              className="font-sans text-[clamp(2rem,14.5vw,4rem)] font-black leading-[0.9] tracking-tight text-stone-100 focus:outline-none"
            >
              {pack.title
                .split(' ')
                .filter(Boolean)
                .map((word, index) => (
                  <span key={index} className="block">
                    {word}
                  </span>
                ))}
            </h1>
            <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-stone-300">
              {pack.description}
            </p>
          </div>
          <ChevronDown
            aria-hidden="true"
            className="curated-scroll-cue relative mt-auto size-5 shrink-0 self-center text-stone-400 motion-reduce:hidden"
          />
        </section>
        {pack.chapters.map((chapter) => (
          <section
            key={chapter.id}
            {...sectionProps(chapter.id)}
            aria-labelledby={`chapter-${chapter.id}`}
            className={`${sectionClass} flex flex-col justify-start gap-5 px-4 pb-[calc(var(--safe-bottom)+2rem)] pt-[calc(var(--safe-top)+4rem)]`}
          >
            <div data-reveal="title">
              <h2
                id={`chapter-${chapter.id}`}
                className="font-serif text-3xl font-bold text-stone-100"
              >
                {chapter.title}
              </h2>
            </div>
            <ChapterArt chapter={chapter} onOpen={openFilm} />
            {/* The banner already shows the first two films, so the grid has the rest. */}
            {chapter.films.length > 2 && (
              <div>
                <FilmRail
                  onOpen={openFilm}
                  films={gridFilms.get(chapter.id)}
                  grid
                  label={`${chapter.title} films`}
                />
              </div>
            )}
          </section>
        ))}
      </div>
      {activeFilm && (
        <FilmPreview
          key={activeFilm.id}
          film={activeFilm}
          items={items}
          removedItems={removedItems}
          onAddItem={onAddItem}
          onOpenItem={onOpenItem}
          onOpenRemoved={onOpenRemoved}
          onClose={closeFilm}
        />
      )}
    </Dialog>
  );
}
