import React, {
  useEffect,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Plus, Search, X } from 'lucide-react';
import { flushSync } from 'react-dom';
import useDirectorsHistory from '../app/useDirectorsHistory.js';
import Dialog from '../components/ui/Dialog.jsx';
import {
  providerIdFor,
  findByFilmId,
  toWatchlistPayload,
} from '../components/curated/watchlistFilm.js';
import catalog from '../config/directorEssentials.json';
import {
  loadFilm,
  prefetchFilms,
  retryWhenOnline,
} from '../components/curated/filmMedia.js';
import { getMediaDetails } from '../services/mediaApi/client.js';
import DirectorsSplash from '../components/directors/DirectorsSplash.jsx';
import DirectorFinder from '../components/directors/DirectorFinder.jsx';
import DepthCarousel from '../components/directors/DepthCarousel.jsx';

const COUNT_WORDS = { 12: 'Twelve', 15: 'Fifteen' };

const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400';

const OptionalArt = ({
  src,
  className,
  filter,
  children,
  ready = false,
  ...rest
}) => {
  const [loaded, setLoaded] = useState(ready);
  const [failed, setFailed] = useState(false);
  const image = useRef(null);
  // A cached image is already decoded: show it in the same frame, so it is
  // there when a director transition captures the new screen.
  useLayoutEffect(() => {
    if (image.current?.complete && image.current.naturalWidth) setLoaded(true);
  }, [src]);
  return (
    !failed && (
      <>
        <img
          {...rest}
          ref={image}
          src={src}
          alt=""
          style={filter ? { filter } : undefined}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`${className} ${loaded ? '' : 'hidden'}`}
        />
        {loaded && children}
      </>
    )
  );
};

// Directors whose signature is a PNG rather than an SVG.
const SIGNATURE_FILE = {
  'ingmar-bergman': 'signature.png',
  'wong-kar-wai': 'signature.png',
};
// Signatures that need a credit (Creative Commons, from Wikimedia Commons).
const SIGNATURE_CREDIT = {
  'ingmar-bergman': {
    by: 'Excreto',
    licence: 'CC BY-SA 3.0',
    url: 'https://commons.wikimedia.org/wiki/File:Ingmar_Bergman_Signature.png',
  },
  'martin-scorsese': {
    by: 'Machete kills',
    licence: 'CC BY-SA 4.0',
    url: 'https://commons.wikimedia.org/wiki/File:Scorsese-signature_2.svg',
  },
};

// Keep in step with the director-stage fades in index.css.
const FOCUS_MS = 260;
const REVEAL_MS = 320;

const signatureStyle =
  'mt-2 object-contain object-left opacity-95 mix-blend-screen [filter:invert(1)_drop-shadow(0_0_0.6px_rgb(255_255_255))]';
const landingPortraitFilter =
  'grayscale(1) sepia(0.32) contrast(1.1) brightness(0.92)';

// Where the whole photo sits in a frame showing it with object-fit: cover.
const coverRect = (box, aspect, x, y) => {
  const width = Math.max(box.width, box.height * aspect);
  const height = width / aspect;
  return {
    left: (box.width - width) * x,
    top: (box.height - height) * y,
    width,
    height,
  };
};
const MORPH = { duration: 560, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' };
// The card crops the photo by height and the hero by width, so a plain
// crossfade shows two faces. Move both snapshots on one shared photo instead.
const keepPhotoInRegister = (from, to, aspect) => {
  const photos = [from, to].map((side) =>
    coverRect(side.box, aspect, 0.5, side.y),
  );
  for (const [pseudo, side, photo] of [
    ['old', from, photos[0]],
    ['new', to, photos[1]],
  ]) {
    const u = -photo.left / photo.width;
    const v = -photo.top / photo.height;
    const scale = (other) => other.width / photo.width;
    document.documentElement.animate(
      photos.map((other) => ({
        width: `${side.box.width}px`,
        height: `${side.box.height}px`,
        transformOrigin: '0 0',
        transform: `translate(${other.left + u * other.width}px, ${
          other.top + v * other.height
        }px) scale(${scale(other)})`,
      })),
      {
        ...MORPH,
        fill: 'both',
        pseudoElement: `::view-transition-${pseudo}(director-portrait)`,
      },
    );
  }
};

const renderDirectorCard = (entry, ready) => {
  const base = `/assets/collections/legendary-directors/directors/${entry.id}`;
  return (
    <>
      <span
        data-director-part="portrait"
        className="pointer-events-none absolute inset-0 block"
      >
        <OptionalArt
          ready={ready}
          src={`${base}/portrait.webp`}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[center_20%]"
          filter={landingPortraitFilter}
        >
          <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-stone-950 from-10% via-stone-950/80 via-35% to-transparent to-75%" />
        </OptionalArt>
      </span>
      <span className="absolute inset-x-0 bottom-0 block p-5">
        <span
          data-director-part="name"
          className="block w-fit font-serif text-3xl leading-[0.95] tracking-tight text-stone-100"
        >
          {entry.name}
        </span>
        <OptionalArt
          data-director-part="signature"
          src={`${base}/${SIGNATURE_FILE[entry.id] || 'signature.svg'}`}
          className={`h-12 max-w-[65%] ${signatureStyle}`}
        />
        {entry.description && (
          <span
            data-director-fade
            className="mt-2 block text-xs leading-snug text-stone-300"
          >
            {entry.description}
          </span>
        )}
      </span>
    </>
  );
};

const portraitMask =
  'linear-gradient(to right, transparent, black 12%, black 88%, transparent), linear-gradient(to bottom, transparent, black 14%, black 52%, transparent 98%)';

const DirectorsNavigation = ({ label, onBack, onFind, scrolled }) => (
  <>
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-0 top-0 z-10 h-[calc(var(--safe-top)+4.5rem)] bg-gradient-to-b from-stone-950 via-stone-950/90 to-transparent transition-opacity motion-reduce:transition-none ${
        scrolled ? 'opacity-100' : 'opacity-0'
      }`}
    />
    {onFind && (
      <button
        type="button"
        data-director-fade="chrome"
        aria-label="Find a director"
        onClick={onFind}
        className={`absolute right-[calc(4.25rem+var(--safe-right))] top-[max(1rem,calc(var(--safe-top)+0.5rem))] z-20 flex size-11 items-center justify-center rounded-full bg-stone-950/75 text-stone-100 ring-1 ring-stone-100/15 backdrop-blur ${focusRing}`}
      >
        <Search className="h-5 w-5" aria-hidden="true" />
      </button>
    )}
    <button
      type="button"
      data-director-fade="chrome"
      aria-label={label}
      onClick={onBack}
      className={`absolute right-[calc(1rem+var(--safe-right))] top-[max(1rem,calc(var(--safe-top)+0.5rem))] z-20 flex size-11 items-center justify-center rounded-full bg-stone-950/75 text-stone-100 ring-1 ring-stone-100/15 backdrop-blur ${focusRing}`}
    >
      <X className="h-5 w-5" aria-hidden="true" />
    </button>
  </>
);

const DirectorHero = ({ id, name, ready }) => {
  const [portrait, setPortrait] = useState(ready ? 'loaded' : 'pending');
  const base = `/assets/collections/legendary-directors/directors/${id}`;
  const portraitSrc = `${base}/portrait.webp`;
  const hasPortrait = portrait === 'loaded';
  return (
    <div data-director-hero className={hasPortrait ? 'pb-7' : 'pb-7 pt-16'}>
      <div
        className={`relative overflow-hidden ${
          hasPortrait ? '-mx-4' : 'rounded-2xl bg-stone-900'
        }`}
      >
        {hasPortrait && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden [mask-image:radial-gradient(ellipse,black_30%,transparent_72%)]"
          >
            <span
              className="absolute inset-0 scale-110 bg-cover bg-top opacity-40 blur-[48px] brightness-50"
              style={{ backgroundImage: `url(${portraitSrc})` }}
            />
          </span>
        )}
        <div data-director-part="portrait" className="relative">
          {portrait !== 'failed' && (
            <img
              src={portraitSrc}
              alt=""
              onLoad={() => setPortrait('loaded')}
              onError={() => setPortrait('failed')}
              style={{
                WebkitMaskImage: portraitMask,
                WebkitMaskComposite: 'source-in',
                maskImage: portraitMask,
                maskComposite: 'intersect',
              }}
              className={`pointer-events-none relative aspect-[4/5] w-full object-cover object-top ${
                hasPortrait ? '' : 'hidden'
              }`}
            />
          )}
          {hasPortrait && (
            <span className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-stone-950 via-stone-950/65 to-transparent" />
          )}
        </div>
        <div
          className={
            hasPortrait ? 'absolute inset-x-0 bottom-0 px-4 pb-5' : 'p-5'
          }
        >
          <h2
            data-director-part="name"
            className="w-fit font-serif text-[clamp(2.25rem,11vw,4.5rem)] font-semibold leading-[0.95] tracking-tight text-stone-100"
          >
            {name}
          </h2>
          <OptionalArt
            data-director-part="signature"
            src={`${base}/${SIGNATURE_FILE[id] || 'signature.svg'}`}
            className={`h-16 max-w-[65%] ${signatureStyle}`}
          />
        </div>
      </div>
    </div>
  );
};

const FilmPoster = ({ film }) => {
  const ref = useRef(null);
  const [poster, setPoster] = useState('');
  useEffect(() => {
    let active = true;
    let stopRetry = () => {};
    const load = () =>
      loadFilm(film).then((data) => {
        if (!active) return;
        setPoster(data?.posterUrl || data?.poster || '');
        if (!data) stopRetry = retryWhenOnline(load);
      });
    if (!window.IntersectionObserver) load();
    const observer =
      window.IntersectionObserver &&
      new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            load();
            observer.disconnect();
          }
        },
        { rootMargin: '150px' },
      );
    if (observer && ref.current) observer.observe(ref.current);
    return () => {
      active = false;
      stopRetry();
      observer?.disconnect();
    };
  }, [film]);
  return (
    <span
      ref={ref}
      className="block aspect-[2/3] w-full overflow-hidden rounded bg-stone-800"
    >
      {poster && (
        <img
          src={poster}
          alt=""
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
          onError={() => setPoster('')}
        />
      )}
    </span>
  );
};

const RATINGS_PATH = '/assets/collections/legendary-directors/ratings';
// Rotten Tomatoes' own rule: 60% or higher is Fresh, below 60% is Rotten.
const FRESH_THRESHOLD = 60;

const Scores = ({ film }) => {
  const imdb = film.imdb?.rating;
  const rt = film.rt?.tomatometer;
  return (
    <span className="ml-auto flex shrink-0 flex-col items-end gap-2 text-sm font-semibold tabular-nums text-stone-100">
      <span className="sr-only">
        {`IMDb ${imdb ?? 'n/a'}, Rotten Tomatoes ${
          rt == null ? 'n/a' : `${rt} percent`
        }`}
      </span>
      <span aria-hidden="true" className="flex items-center gap-2">
        <img
          src={`${RATINGS_PATH}/imdb.svg`}
          alt=""
          className="h-4 w-auto rounded-[2px]"
        />
        {imdb == null ? 'n/a' : imdb.toFixed(1)}
      </span>
      <span aria-hidden="true" className="flex items-center gap-2">
        {rt != null && (
          <img
            src={`${RATINGS_PATH}/${
              rt >= FRESH_THRESHOLD ? 'fresh' : 'rotten'
            }.svg`}
            alt=""
            className="h-4 w-4"
          />
        )}
        {rt == null ? 'n/a' : `${rt}%`}
      </span>
    </span>
  );
};

const DirectorsCollectionView = ({
  items = [],
  removedItems = [],
  onClose,
  onAddItem,
  onOpenRemoved,
}) => {
  const transition = useRef(null);
  const loadedPortrait = useRef(null);
  const changeStage = (from, to, commit) => {
    const previous = transition.current;
    transition.current = null;
    previous?.cancel();
    if (!document.startViewTransition || !!from.director === !!to.director)
      return commit();

    const id = from.director || to.director;
    const opening = !!to.director;
    const html = document.documentElement;
    const cardOf = () =>
      scrollRef.current?.querySelector(`[data-director-card="${id}"]`);
    const heroOf = () =>
      scrollRef.current?.querySelector('[data-director-hero]');
    const reduced = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    const source =
      cardOf()?.querySelector('[data-director-part="portrait"] img') ||
      heroOf()?.querySelector('img[src$="/portrait.webp"]');
    // Both surfaces use the same asset. Keep it visible through the remount.
    loadedPortrait.current = source?.naturalWidth ? id : null;
    if (from.director) {
      carouselIndex.current = catalog.directors.findIndex(
        (entry) => entry.id === id,
      );
    }
    const aspect = source?.naturalWidth
      ? source.naturalWidth / source.naturalHeight
      : 0;
    // Card photo sits at 20% from the top; the hero photo is top-aligned.
    const frameOf = (root, y) => {
      const box = root
        ?.querySelector('[data-director-part="portrait"]')
        ?.getBoundingClientRect();
      return box?.width && box.height ? { box, y } : null;
    };
    let fromFrame;
    let toFrame;
    // Photo, name and signature travel as their own layers; the rest fades.
    const named = new Set();
    const nameParts = (root) => {
      if (reduced || !root) return;
      for (const part of ['portrait', 'name', 'signature']) {
        const element = root.querySelector(`[data-director-part="${part}"]`);
        if (!element) continue;
        element.style.viewTransitionName = `director-${part}`;
        named.add(element);
      }
    };
    const clearNames = () => {
      for (const element of named) element.style.viewTransitionName = '';
      named.clear();
    };
    const clearStage = () => {
      delete html.dataset.directorStage;
      delete html.dataset.directorMorph;
      scrollRef.current
        ?.querySelector('[data-director-focused]')
        ?.removeAttribute('data-director-focused');
    };
    let timer;
    const current = {
      cancel: () => {
        clearTimeout(timer);
        current.api?.skipTransition();
        clearNames();
        clearStage();
      },
    };
    transition.current = current;

    const morph = () => {
      if (transition.current !== current) return;
      nameParts(opening ? cardOf() : heroOf());
      if (!reduced) html.dataset.directorMorph = opening ? 'open' : 'close';
      fromFrame = opening ? frameOf(cardOf(), 0.2) : frameOf(heroOf(), 0);
      current.api = document.startViewTransition(() => {
        if (transition.current !== current) return;
        clearNames();
        // Closing: the carousel returns with only this card showing.
        if (opening) delete html.dataset.directorStage;
        else if (!reduced) html.dataset.directorStage = 'return';
        flushSync(commit);
        const target = opening ? heroOf() : cardOf();
        if (!opening && !reduced)
          target?.setAttribute('data-director-focused', '');
        nameParts(target);
        toFrame = opening ? frameOf(target, 0) : frameOf(target, 0.2);
      });
      current.api.ready?.then(
        () => {
          if (reduced || !aspect || !fromFrame || !toFrame) return;
          if (transition.current === current)
            keepPhotoInRegister(fromFrame, toFrame, aspect);
        },
        () => {},
      );
      const done = () => {
        if (transition.current !== current) return;
        clearNames();
        delete html.dataset.directorMorph;
        transition.current = null;
        if (opening || reduced) return clearStage();
        // Then everything around the card fades back in.
        html.dataset.directorStage = 'reveal';
        timer = setTimeout(() => {
          if (html.dataset.directorStage === 'reveal') clearStage();
        }, REVEAL_MS);
      };
      current.api.finished.then(done, done);
    };

    if (!opening || reduced) return morph();
    // Opening: everything but the tapped card fades to black first.
    cardOf()?.setAttribute('data-director-focused', '');
    html.dataset.directorStage = 'focus';
    timer = setTimeout(morph, FOCUS_MS);
  };
  const { stage, navigate, back } = useDirectorsHistory(onClose, changeStage);
  const selected = stage.director;
  const activeFilm = stage.film;
  const carouselIndex = useRef(0);
  const [expanded, setExpanded] = useState(false);
  const [finding, setFinding] = useState(false);
  const [turnTo, setTurnTo] = useState(null);
  const focusFirstRevealed = useRef(false);
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [retry, setRetry] = useState(0);
  const [posterFailed, setPosterFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState('');
  const [scrolled, setScrolled] = useState(false);
  const scrollRef = useRef(null);
  const headingRef = useRef(null);
  const directoryScroll = useRef(0);
  const openerRef = useRef(null);

  const selectedDirector = catalog.directors.find(
    (entry) => entry.id === selected,
  );
  const ownedIds = useMemo(
    () => new Set(items.map(providerIdFor).filter(Boolean)),
    [items],
  );
  const removedIds = useMemo(
    () => new Set(removedItems.map(providerIdFor).filter(Boolean)),
    [removedItems],
  );

  useEffect(() => {
    if (!activeFilm) {
      setPreview(null);
      setPreviewError('');
      return undefined;
    }
    let active = true;
    setPreview(null);
    setPreviewError('');
    setPreviewLoading(true);
    setPosterFailed(false);
    getMediaDetails({
      provider: 'tmdb',
      providerId: activeFilm.providerId,
      type: 'movie',
    })
      .then((data) => {
        if (!active) return;
        if (
          data?.provider !== 'tmdb' ||
          String(data.providerId) !== String(activeFilm.providerId) ||
          (data.type && data.type !== 'movie')
        ) {
          throw new Error('Provider identity mismatch');
        }
        setPreview(data);
      })
      .catch(() => {
        if (active) setPreviewError('Film details could not be verified.');
      })
      .finally(() => {
        if (active) setPreviewLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeFilm?.providerId, retry]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = selected ? 0 : directoryScroll.current;
      setScrolled(scrollRef.current.scrollTop > 0);
    }
    if (!selected && openerRef.current) {
      requestAnimationFrame(() =>
        document
          .querySelector(`[data-director-card="${openerRef.current}"]`)
          ?.focus({ preventScroll: true }),
      );
    } else headingRef.current?.focus({ preventScroll: true });
  }, [selected]);

  useEffect(() => {
    if (!expanded || !focusFirstRevealed.current) return;
    focusFirstRevealed.current = false;
    // Keep the keyboard user's place: the toggle has just moved below the new rows.
    document
      .querySelector('[data-essential-rank="6"] button')
      ?.focus({ preventScroll: true });
  }, [expanded]);

  // Warm the first three films of the front director and both neighbours, plus
  // one more in the direction the wheel is travelling.
  const warmWheel = useCallback((index, direction) => {
    const { directors } = catalog;
    const spots = [0, -1, 1];
    if (direction) spots.push(2 * direction);
    spots.forEach((offset, i) => {
      const entry =
        directors[(index + offset + directors.length) % directors.length];
      prefetchFilms(entry.films.slice(0, 3), { low: i > 0 });
    });
  }, []);
  // Opening a director: the first three now, the rest straight after.
  useEffect(() => {
    if (!selected) return;
    const entry = catalog.directors.find((d) => d.id === selected);
    if (!entry) return;
    prefetchFilms(entry.films.slice(0, 3), { low: false });
    prefetchFilms(entry.films.slice(3));
  }, [selected]);

  const openDirector = (entry) => {
    if (transition.current) return;
    carouselIndex.current = catalog.directors.indexOf(entry);
    directoryScroll.current = scrollRef.current?.scrollTop || 0;
    openerRef.current = entry.id;
    setExpanded(false);
    navigate({ director: entry.id, film: null });
  };
  const openFilm = (film) => {
    navigate({ director: selected, film });
    setSaveNotice('');
  };
  const saveFilm = async () => {
    if (!preview || saving || !activeFilm) return;
    if (removedIds.has(activeFilm.providerId)) return;
    if (ownedIds.has(activeFilm.providerId)) return;
    setSaving(true);
    setSaveNotice('');
    try {
      if (typeof onAddItem !== 'function')
        throw new Error('Saving is unavailable.');
      const outcome = await onAddItem(toWatchlistPayload(preview), {
        allowRestore: false,
      });
      if (outcome?.status === 'added') {
        setSaveNotice('Added to your shared shelf.');
      } else if (outcome?.status === 'restored') {
        setSaveNotice('Restored to your shared shelf.');
      } else if (outcome?.status === 'exists') {
        setSaveNotice('Already on your shared shelf.');
      } else if (outcome?.status === 'removed') {
        setSaveNotice('This title is in Recently removed. Restore it there.');
      } else {
        setSaveNotice(
          'Could not confirm the save. Check your shelf and try again.',
        );
      }
    } catch {
      setSaveNotice('Could not save this title. Try again.');
    } finally {
      setSaving(false);
    }
  };

  // The cover splash plays once, on the first landing, not after each director.
  const [splash, setSplash] = useState(true);
  const finishSplash = useCallback(() => setSplash(false), []);
  useEffect(() => {
    if (selected) setSplash(false);
  }, [selected]);

  const heading = selectedDirector?.name || catalog.title;
  const scoresRead = new Date(
    selectedDirector?.scoresReadOn || catalog.scoresReadOn,
  ).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const introFirst = `${
    COUNT_WORDS[catalog.directors.length] ?? catalog.directors.length
  } filmmakers.`;
  const introSecond = 'A considered selection of their essential films.';
  const intro = [
    ['1', introFirst.split(' ')],
    ['2', introSecond.split(' ')],
  ];
  const films = useMemo(
    () =>
      (selectedDirector?.films || []).map((film) => ({
        ...film,
        providerId: String(film.tmdbId),
      })),
    [selectedDirector],
  );
  const watchNext = films
    .filter((film) => {
      const item = findByFilmId(items, film.providerId);
      return (item?.userState?.status || item?.status) !== 'watched';
    })
    .slice(0, 3);

  return (
    <Dialog
      onClose={back}
      onKeyDownCapture={splash ? finishSplash : undefined}
      aria-labelledby="directors-page-heading"
      className="fixed inset-0 z-40 mx-auto flex max-w-md flex-col bg-stone-950 pb-[var(--safe-bottom)]"
    >
      {!activeFilm && (
        <DirectorsNavigation
          label={selected ? 'Close director' : 'Close collection'}
          onBack={back}
          onFind={!selected && !splash ? () => setFinding(true) : undefined}
          scrolled={scrolled}
        />
      )}
      <div
        ref={scrollRef}
        onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 0)}
        className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-[var(--safe-top)] ${
          selected ? 'pb-12' : ''
        }`}
      >
        <h1
          ref={headingRef}
          tabIndex={-1}
          id="directors-page-heading"
          className="sr-only"
        >
          {heading}
        </h1>
        {!selected && (
          <div className="flex h-full min-h-min flex-col">
            {splash && (
              <DirectorsSplash
                finish={finishSplash}
                index={carouselIndex.current}
              />
            )}
            <div
              data-director-fade
              className={`relative shrink-0 border-b pb-6 pt-16 [@media(max-height:720px)]:pb-3 ${
                splash ? 'border-transparent' : 'border-stone-800/80'
              }`}
            >
              <div
                aria-hidden="true"
                className="relative font-serif text-[clamp(1.75rem,11.5vw,3.5rem)] font-semibold uppercase leading-[0.95] tracking-tight text-amber-300"
              >
                {catalog.title.split(' ').map((word) => (
                  <span key={word} className="block w-fit">
                    {word}
                  </span>
                ))}
              </div>
              {splash && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-px h-px bg-stone-800/80"
                />
              )}
              <p className="mt-3 max-w-xs text-sm leading-relaxed text-stone-400">
                {splash ? (
                  <>
                    {intro.map(([sentence, words]) =>
                      words.map((word, i) => (
                        <React.Fragment key={`${sentence}-${i}`}>
                          <span
                            data-reveal-word={sentence}
                            className="inline-block"
                          >
                            {word}
                          </span>{' '}
                        </React.Fragment>
                      )),
                    )}
                  </>
                ) : (
                  `${introFirst} ${introSecond}`
                )}
              </p>
            </div>
            <section
              aria-label="Explore directors"
              className="flex flex-1 flex-col pt-6 [@media(max-height:720px)]:pt-3"
            >
              <DepthCarousel
                items={catalog.directors}
                initialIndex={carouselIndex.current}
                onOpen={openDirector}
                turnTo={turnTo}
                onActiveChange={warmWheel}
                renderItem={(entry) =>
                  renderDirectorCard(entry, loadedPortrait.current === entry.id)
                }
              />
            </section>
          </div>
        )}
        {selected && (
          <>
            <DirectorHero
              ready={loadedPortrait.current === selected}
              key={selected}
              id={selected}
              name={selectedDirector.name}
            />
            {watchNext.length > 0 && (
              <section aria-label="Watch Next">
                <h3 className="font-serif text-2xl font-semibold leading-tight text-stone-100">
                  Watch Next
                </h3>
                <p className="mt-1 text-sm text-stone-400">
                  Essentials you haven't watched yet.
                </p>
                <div className="mt-4 grid grid-cols-3 gap-3">
                  {watchNext.map((film) => (
                    <button
                      key={film.tmdbId}
                      type="button"
                      onClick={(event) => {
                        event.currentTarget.focus({ preventScroll: true });
                        openFilm(film);
                      }}
                      className={`flex min-w-0 flex-col justify-start text-left ${focusRing}`}
                    >
                      <FilmPoster film={film} />
                      <span
                        title={film.title}
                        className="mt-2 line-clamp-3 font-serif text-sm text-stone-100"
                      >
                        {film.title}
                      </span>
                      <span className="text-xs text-stone-400">
                        {film.year}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}
            <section
              aria-label="Essentials"
              className="mt-8 border-t border-stone-800 pt-6"
            >
              <h3 className="font-serif text-2xl font-semibold leading-tight text-stone-100">
                Essentials
              </h3>
              <ol
                id="director-essentials"
                className="mt-4 divide-y divide-stone-800"
              >
                {films.slice(0, expanded ? films.length : 5).map((film) => (
                  <li
                    key={film.tmdbId}
                    value={film.rank}
                    data-essential-rank={film.rank}
                  >
                    <button
                      type="button"
                      onClick={(event) => {
                        event.currentTarget.focus({ preventScroll: true });
                        openFilm(film);
                      }}
                      className={`flex w-full items-center gap-3 py-2 text-left ${focusRing}`}
                    >
                      <span className="w-14 shrink-0 text-center font-serif text-[2.75rem] font-semibold leading-none tabular-nums text-amber-300">
                        {film.rank}
                        <span className="sr-only">
                          {film.rank <= 3 ? ', signature film' : ''}
                        </span>
                      </span>
                      <span className="w-20 shrink-0">
                        <FilmPoster film={film} />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-serif text-base text-stone-100">
                          {film.title}
                        </span>
                        <span className="text-xs text-stone-400">
                          {film.year}
                        </span>
                      </span>
                      <Scores film={film} />
                    </button>
                  </li>
                ))}
              </ol>
              {films.length > 5 && (
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls="director-essentials"
                  onClick={() => {
                    focusFirstRevealed.current = !expanded;
                    setExpanded((value) => !value);
                  }}
                  className={`mt-2 min-h-11 text-sm text-amber-200 ${focusRing}`}
                >
                  {expanded ? 'Show fewer' : `View all ${films.length}`}
                </button>
              )}
              <p className="mt-5 text-xs text-stone-400">
                Scores from IMDb and Rotten Tomatoes, read {scoresRead}
              </p>
            </section>
          </>
        )}
        {finding && !selected && (
          <DirectorFinder
            directors={catalog.directors}
            onClose={() => setFinding(false)}
            onPick={(index) => {
              carouselIndex.current = index;
              setFinding(false);
              setTurnTo({ index });
            }}
          />
        )}
        {selected && activeFilm && (
          <Dialog
            onClose={back}
            aria-labelledby="director-film-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/85 p-4"
          >
            <section
              className="max-h-[85dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-stone-700 bg-stone-900 p-5"
              aria-label="Film details"
            >
              <button
                type="button"
                onClick={back}
                className={`mb-4 min-h-11 text-sm text-stone-300 ${focusRing}`}
              >
                Close film details
              </button>
              <p className="mb-3 text-[0.6875rem] font-bold uppercase tracking-[0.2em] text-amber-300">
                Directed by {selectedDirector?.name}
              </p>
              <h2
                id="director-film-title"
                className="font-serif text-3xl text-stone-100"
              >
                {activeFilm.title}
              </h2>
              <p className="mt-2 text-sm text-stone-400">{activeFilm.year}</p>
              {previewLoading && (
                <p role="status" className="mt-6 text-sm text-stone-400">
                  Verifying film details…
                </p>
              )}
              {previewError && (
                <p role="alert" className="mt-6 text-sm text-stone-300">
                  {previewError}
                  <button
                    type="button"
                    onClick={() => setRetry((value) => value + 1)}
                    className={`mt-2 block min-h-11 text-sm text-amber-200 ${focusRing}`}
                  >
                    Try again
                  </button>
                </p>
              )}
              {preview && (
                <>
                  <div className="mt-5 flex items-start gap-4">
                    {preview.posterUrl && !posterFailed && (
                      <img
                        src={preview.posterUrl}
                        onError={() => setPosterFailed(true)}
                        alt=""
                        className="w-28 shrink-0 rounded-lg object-cover"
                      />
                    )}
                    <p className="text-sm leading-relaxed text-stone-300">
                      {preview.overview || 'No synopsis available.'}
                    </p>
                  </div>
                  {ownedIds.has(activeFilm.providerId) ? (
                    <p className="mt-6 text-sm text-amber-200">On your shelf</p>
                  ) : removedIds.has(activeFilm.providerId) ? (
                    <div className="mt-6 rounded-xl border border-stone-800 bg-stone-900 p-3">
                      <p className="text-sm text-stone-300">
                        This title is in Recently removed. Restore it there to
                        preserve your previous details.
                      </p>
                      {onOpenRemoved && (
                        <button
                          type="button"
                          onClick={onOpenRemoved}
                          className={`mt-2 min-h-11 text-sm text-amber-300 ${focusRing}`}
                        >
                          Open Recently removed
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={saving || typeof onAddItem !== 'function'}
                      onClick={saveFilm}
                      className={`mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-600 px-5 py-2 text-sm font-semibold text-stone-950 disabled:opacity-50 ${focusRing}`}
                    >
                      <Plus className="h-4 w-4" />
                      {saving ? 'Saving…' : 'Add to shelf'}
                    </button>
                  )}
                  {saveNotice && (
                    <p role="status" className="mt-3 text-xs text-stone-400">
                      {saveNotice}
                    </p>
                  )}
                </>
              )}
            </section>
          </Dialog>
        )}
        {SIGNATURE_CREDIT[selected] && (
          <footer className="mt-10 border-t border-stone-800/60 pt-5 text-[0.6875rem] leading-relaxed text-stone-400">
            Signature:{' '}
            <a
              href={SIGNATURE_CREDIT[selected].url}
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              {SIGNATURE_CREDIT[selected].by}
            </a>
            , {SIGNATURE_CREDIT[selected].licence}, via Wikimedia Commons
          </footer>
        )}
      </div>
    </Dialog>
  );
};

export default DirectorsCollectionView;
