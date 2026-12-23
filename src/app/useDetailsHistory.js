import { useCallback, useEffect, useRef, useState } from 'react';

// The film details modal gets its own history entry, so the Android back
// gesture closes the modal and lands exactly where the person was. Other
// overlays (the director finder) pass their own key.
export default function useDetailsHistory(DETAILS_KEY = '__hearthDetails') {
  const [item, setItem] = useState(null);
  const pendingBack = useRef(false);

  useEffect(() => {
    const onPop = (event) => {
      pendingBack.current = false;
      if (!event.state?.[DETAILS_KEY]) setItem(null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [DETAILS_KEY]);

  const open = useCallback(
    (next) => {
      if (pendingBack.current) return;
      const current = window.history.state || {};
      // Already open (for example a refreshed item): swap it, add no entry.
      if (!current[DETAILS_KEY]) {
        const navigation = current.__hearthNavigation;
        window.history.pushState(
          {
            ...current,
            __hearthNavigation: {
              view: navigation?.view || 'tonight',
              depth: (navigation?.depth || 0) + 1,
            },
            [DETAILS_KEY]: true,
          },
          '',
        );
      }
      setItem(next);
    },
    [DETAILS_KEY],
  );

  const close = useCallback(() => {
    if (pendingBack.current) return;
    if (window.history.state?.[DETAILS_KEY]) {
      pendingBack.current = true;
      window.history.back();
    } else {
      setItem(null);
    }
  }, [DETAILS_KEY]);

  return { item, open, replace: setItem, close };
}
