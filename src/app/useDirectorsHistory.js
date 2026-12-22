import { useEffect, useRef, useState } from 'react';

const KEY = '__hearthDirectors';
// Each layer shares Hearth's top-level view marker, so Back consumes only one
// Directors layer while Tonight and its scroll container stay mounted.
export default function useDirectorsHistory(onClose, changeStage) {
  const [stage, setStage] = useState(
    () => window.history.state?.[KEY] || { director: null, film: null },
  );
  const update = useRef();
  update.current = (next) => changeStage(stage, next, () => setStage(next));
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const pending = useRef(false);
  useEffect(() => {
    const current = window.history.state || {};
    if (!current[KEY]) {
      const navigation = current.__hearthNavigation;
      window.history.pushState(
        {
          ...current,
          __hearthNavigation: {
            view: navigation?.view || 'tonight',
            depth: (navigation?.depth || 0) + 1,
          },
          [KEY]: { director: null, film: null },
        },
        '',
      );
    }
    const pop = (event) => {
      pending.current = false;
      if (event.state?.[KEY]) update.current(event.state[KEY]);
      else closeRef.current?.();
    };
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);
  const navigate = (next) => {
    if (pending.current) return;
    const current = window.history.state || {};
    const navigation = current.__hearthNavigation;
    window.history.pushState(
      {
        ...current,
        __hearthNavigation: {
          view: navigation?.view || 'tonight',
          depth: (navigation?.depth || 0) + 1,
        },
        [KEY]: next,
      },
      '',
    );
    update.current(next);
  };
  const back = () => {
    if (pending.current) return;
    pending.current = true;
    window.history.back();
  };
  return { stage, navigate, back };
}
