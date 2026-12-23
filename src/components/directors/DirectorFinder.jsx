import React, { useMemo, useState } from 'react';
import Dialog from '../ui/Dialog.jsx';

// shortcut: hyphenated given names (Bong Joon-ho, Wong Kar-wai) sort by the first word; upgrade to a sortName field if the roster grows.
const lastName = (name) => {
  const words = name.split(' ');
  return words.at(-1).includes('-') ? words[0] : words.at(-1);
};
// Matches the start of any word, so "co" finds Coppola but not Hitchcock.
const matches = (name, term) =>
  name
    .toLowerCase()
    .split(/[\s-]+/)
    .some((word) => word.startsWith(term)) ||
  (term.includes(' ') && name.toLowerCase().includes(term));

// A bottom sheet: type to narrow the list, tap a name and the wheel turns to them.
export default function DirectorFinder({ directors, onPick, onClose }) {
  const [query, setQuery] = useState('');
  // A to Z by surname, so the list never reads as a ranking.
  const rows = useMemo(() => {
    const term = query.trim().toLowerCase();
    return directors
      .map((director, index) => ({ director, index }))
      .filter(({ director }) => matches(director.name, term))
      .sort((a, b) =>
        lastName(a.director.name).localeCompare(lastName(b.director.name)),
      );
  }, [directors, query]);

  return (
    <Dialog
      onClose={onClose}
      aria-labelledby="find-director-title"
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className="fixed inset-0 z-50 flex items-end bg-stone-950/70"
    >
      <section className="mx-auto flex max-h-[80dvh] w-full max-w-md flex-col rounded-t-2xl border border-b-0 border-stone-700 bg-stone-900 px-4 pb-[calc(var(--safe-bottom)+1rem)] pt-4">
        <div className="flex items-center justify-between">
          <h2
            id="find-director-title"
            className="font-serif text-xl font-semibold text-stone-100"
          >
            Find a director
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 px-2 text-sm text-stone-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            Close
          </button>
        </div>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name"
          aria-label="Search directors by name"
          className="mt-2 min-h-11 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 text-base text-stone-100 placeholder:text-stone-500 focus:border-amber-300 focus:outline-none"
        />
        <ul className="mt-2 min-h-0 flex-1 divide-y divide-stone-800 overflow-y-auto overscroll-contain">
          {rows.map(({ director, index }) => (
            <li key={director.id}>
              <button
                type="button"
                onClick={() => onPick(index)}
                className="flex min-h-14 w-full items-center gap-3 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                <img
                  src={`/assets/collections/legendary-directors/directors/${director.id}/portrait.webp`}
                  alt=""
                  loading="lazy"
                  className="size-10 shrink-0 rounded-full object-cover object-top [filter:grayscale(1)_sepia(0.32)_contrast(1.1)_brightness(0.92)]"
                />
                <span className="font-serif text-lg text-stone-100">
                  {director.name}
                </span>
              </button>
            </li>
          ))}
          {rows.length === 0 && (
            <li className="py-4 text-sm text-stone-400">
              No director matches that name.
            </li>
          )}
        </ul>
      </section>
    </Dialog>
  );
}
