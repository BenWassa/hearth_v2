import React from 'react';
import { Plus } from 'lucide-react';

export function PlusBadge() {
  return (
    <span
      role="img"
      aria-label="Not on your shelf"
      className="pointer-events-none absolute bottom-2 right-2 grid h-6 w-6 place-items-center rounded-full bg-stone-900 text-amber-400"
    >
      <Plus aria-hidden="true" size={16} />
    </span>
  );
}
