'use client';

import { useId, useState } from 'react';
import type { PickOption } from '@/lib/characterOptions';
import type { SubclassRef } from '@/lib/creator/build';
import { booksIn, filterGrid } from '@/lib/creator/gridFilter';
import { editionBadge } from '@/lib/creator/pickPanel';
import { PickTile } from './PickTile';

/** Portraits shown before "Show all". */
const FIRST = 4;

/**
 * "Where will your story take you?": portraits of the subclasses of the chosen class, inside the
 * class panel. Same edition and book filters as the Subclass step, which a portrait opens.
 */
export function ClassPaths({
  className,
  level,
  options,
  refs,
  books,
  value,
  onOpen,
}: {
  className: string;
  /** The level at which the class gives a subclass, when known. */
  level: number | null;
  options: PickOption[];
  refs: Record<string, SubclassRef>;
  books: string[];
  /** The subclass already planned, if any. */
  value: string;
  onOpen: (name: string) => void;
}) {
  const [all, setAll] = useState(false);
  const listId = useId();
  const codes = booksIn(options);
  const list = filterGrid(options, { query: '', books: books.filter((b) => codes.includes(b)) });
  if (list.length === 0) return null;
  const shown = all ? list : list.slice(0, FIRST);
  return (
    <section aria-label={`${className} subclasses`} className="mt-4 border-t border-line pt-3">
      <h4 className="text-aux font-semibold text-mist">Where will your story take you?</h4>
      <p className="mt-1 text-aux text-bone">
        {level !== null ? `At level ${level} you choose a subclass.` : 'Later on you choose a subclass.'} Open one to read about it and plan ahead.
      </p>
      <ul id={listId} className="mt-2 grid grid-cols-2 gap-2">
        {shown.map((o) => (
          <li key={o.value}>
            <PickTile
              category="subclass"
              label={o.value}
              slug={refs[o.value]?.slug}
              badge={editionBadge(o.ruleset)}
              book={null}
              selected={o.value === value}
              onClick={() => onOpen(o.value)}
            />
          </li>
        ))}
      </ul>
      {list.length > FIRST && (
        <button
          type="button"
          aria-expanded={all}
          aria-controls={listId}
          onClick={() => setAll((v) => !v)}
          className="mt-1 inline-flex min-h-11 items-center rounded px-1 text-aux text-teal underline hover:text-teal-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
        >
          {all ? 'Show fewer' : `Show all ${list.length} subclasses`}
        </button>
      )}
    </section>
  );
}
