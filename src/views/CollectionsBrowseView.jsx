import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import CuratedPackCard from '../components/curated/CuratedPackCard.jsx';
import Dialog from '../components/ui/Dialog.jsx';
import SagaRow from '../components/cards/SagaRow.jsx';
import SagaTile from '../components/cards/SagaTile.jsx';
import WorldHero from '../components/cards/WorldHero.jsx';
import IconButton from '../components/ui/IconButton.jsx';
import { PosterShelf } from '../components/cards/WorldShelves.jsx';
import { buildWorlds } from '../config/collectionWorlds.js';
import {
  preserveSagaOrder,
  sagaName,
  rankSagas,
} from '../domain/media/collectionActivity.js';

// Two destinations share this dialog. With no World it is the plain index of
// every eligible saga (most recently active first, fixed for the visit). With a
// World it is that World's page: artwork, then poster shelves.
const CollectionsBrowseView = ({
  collections,
  packs = [],
  onOpenPack,
  covered = false,
  items = [],
  initialWorldId = null,
  onOpenItem,
  counts,
  onClose,
  onOpenCollection,
  onOpenDirectors,
}) => {
  const worldId = initialWorldId;
  const [clock] = useState(Date.now);
  const [order] = useState(() =>
    rankSagas(collections, { now: clock }).map((saga) => saga.id),
  );
  const [pastHero, setPastHero] = useState(false);
  const scroller = useRef(null);
  const heading = useRef(null);
  useEffect(() => {
    if (worldId) heading.current?.focus({ preventScroll: true });
  }, [worldId]);
  const ranked = useMemo(
    () =>
      preserveSagaOrder(rankSagas(collections, { now: clock, counts }), order),
    [collections, clock, counts, order],
  );
  const world = worldId
    ? buildWorlds(ranked, items).find((entry) => entry.id === worldId)
    : null;
  // Rails: one per big saga, owned films only (nothing is fetched). Every other
  // saga is a tile in the index below.
  const sagaShelves = world
    ? (world.railSagas || [])
        .map((saga) => ({ saga, films: saga.items || [] }))
        .filter(({ films }) => films.length)
    : [];
  const featuredSagaId = sagaShelves.find(({ saga }) => saga.activity?.tier > 0)
    ?.saga.id;
  const tileSagas = world?.tileSagas || [];
  const mediaGroups = world
    ? [
        ['Other films', world.otherFilms || []],
        ['Shorts & specials', world.shorts || []],
        ['TV series', world.shows || []],
      ]
    : [];
  return (
    <Dialog
      onClose={onClose}
      inert={covered ? '' : undefined}
      aria-hidden={covered || undefined}
      aria-labelledby="collections-heading"
      className={`fixed inset-0 z-40 bg-stone-950 flex flex-col max-w-md mx-auto pb-[var(--safe-bottom)] ${
        worldId ? '' : 'pt-[var(--safe-top)]'
      }`}
    >
      {worldId ? (
        <header
          className={`absolute inset-x-0 top-0 z-20 flex justify-end pb-2 pr-[calc(1rem+var(--safe-right))] pt-[max(1rem,calc(var(--safe-top)+0.5rem))] ${
            pastHero ? 'border-b border-stone-800 bg-stone-950' : ''
          }`}
        >
          <IconButton variant="overlay" label="Close world" onClick={onClose}>
            <X className="w-5 h-5" aria-hidden="true" />
          </IconButton>
        </header>
      ) : (
        <header className="flex items-center justify-between gap-2 border-b border-stone-800 px-3 py-2">
          <h1
            id="collections-heading"
            ref={heading}
            tabIndex={-1}
            className="font-serif text-2xl text-stone-100"
          >
            Collections
          </h1>
          <IconButton label="Close collections" onClick={onClose}>
            <X className="w-5 h-5" aria-hidden="true" />
          </IconButton>
        </header>
      )}
      <div
        ref={scroller}
        onScroll={(event) => setPastHero(event.currentTarget.scrollTop > 120)}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pb-8"
      >
        {worldId && world && (
          <WorldHero key={world.id} world={world} headingRef={heading} />
        )}
        {worldId && !world && (
          <h1
            id="collections-heading"
            ref={heading}
            tabIndex={-1}
            className="pt-[calc(var(--safe-top)+64px)] font-serif text-3xl text-stone-100"
          >
            World
          </h1>
        )}
        {!worldId && (onOpenDirectors || packs.length > 0) && (
          <section
            aria-labelledby="curated-index-heading"
            className="border-b border-stone-800 pb-4 pt-5"
          >
            <h2
              id="curated-index-heading"
              className="mb-3 font-serif text-xl text-stone-100"
            >
              Curated collections
            </h2>
            <ul className="grid grid-cols-2 gap-3">
              {packs.map((pack) => (
                <li key={pack.id}>
                  <CuratedPackCard pack={pack} onOpen={onOpenPack} />
                </li>
              ))}
            </ul>
            {onOpenDirectors && (
              <button
                type="button"
                data-directors-index
                onClick={(event) => onOpenDirectors(event.currentTarget)}
                className={`${
                  packs.length ? 'mt-3 ' : ''
                }flex min-h-16 w-full items-center justify-between rounded-xl border border-stone-800 bg-stone-900/60 px-4 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400`}
              >
                <span>
                  <span className="block font-serif text-lg text-stone-100">
                    The Directors
                  </span>
                  <span className="block text-xs text-stone-400">
                    Explore fifteen filmmakers and their films
                  </span>
                </span>
                <span aria-hidden="true" className="text-amber-300">
                  →
                </span>
              </button>
            )}
          </section>
        )}
        {!worldId && (
          <section aria-label="All sagas" className="pt-2">
            <h2
              className={
                packs.length || onOpenDirectors
                  ? 'py-3 font-serif text-xl text-stone-100'
                  : 'sr-only'
              }
            >
              Sagas
            </h2>
            {!ranked.length && (
              <p className="py-6 text-sm text-stone-400">
                Add films from a saga to your shelf and find them together here.
              </p>
            )}
            <div className="divide-y divide-stone-800">
              {ranked.map((saga) => (
                <SagaRow key={saga.id} saga={saga} onOpen={onOpenCollection} />
              ))}
            </div>
          </section>
        )}
        {worldId && world && (
          <div>
            {sagaShelves.map(({ saga, films }) => {
              const featured = saga.id === featuredSagaId;
              const nextTitle = featured
                ? saga.activity?.nextOwnedUnwatched?.title
                : '';
              return (
                <div key={saga.id} data-saga-shelf={saga.id}>
                  <PosterShelf
                    id={saga.id}
                    title={sagaName(saga.title)}
                    reason={nextTitle ? `Next up: ${nextTitle}` : ''}
                    srDetail={`${saga.watchedCount} of ${saga.totalCount} watched on your shelf`}
                    films={films}
                    size={featured ? 'large' : 'regular'}
                    onOpenHeading={() => onOpenCollection(saga)}
                    onOpenFilm={onOpenItem}
                  />
                </div>
              );
            })}
            {tileSagas.length > 0 && (
              <section
                aria-labelledby="world-saga-index-heading"
                data-saga-index
                className="mt-6"
              >
                <h2
                  id="world-saga-index-heading"
                  className="font-serif text-xl leading-snug text-stone-100"
                >
                  {sagaShelves.length ? `More ${world.name}` : 'Sagas'}
                </h2>
                <ul role="list" className="mt-3 grid grid-cols-2 gap-3">
                  {tileSagas.map((saga) => (
                    <li key={saga.id}>
                      <SagaTile saga={saga} onOpen={onOpenCollection} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {mediaGroups.map(
              ([title, films]) =>
                films.length > 0 && (
                  <PosterShelf
                    key={title}
                    id={title}
                    title={title}
                    films={films}
                    onOpenFilm={onOpenItem}
                  />
                ),
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
};
export default CollectionsBrowseView;
