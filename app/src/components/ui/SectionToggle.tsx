'use client';

import type { ReactNode } from 'react';

/**
 * Heading of a collapsible section: the title is a button (keyboard and screen reader friendly,
 * aria-expanded) that folds the section body. Put it where the plain heading was.
 */
export function SectionToggle({
  id,
  title,
  open,
  onToggle,
  controls,
  level = 3,
  className = 'text-section',
  summary,
}: {
  id?: string;
  title: ReactNode;
  open: boolean;
  onToggle: () => void;
  /** id of the element that holds the section body. */
  controls: string;
  level?: 2 | 3;
  className?: string;
  /** Short text shown next to the title while the section is folded. */
  summary?: ReactNode;
}) {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <Heading id={id} className={`min-w-0 ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={controls}
        onClick={onToggle}
        className="-mx-1 inline-flex min-h-9 max-w-full items-center gap-2 rounded px-1 text-left hover:text-teal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
      >
        <span aria-hidden className="inline-block w-3 text-mist">
          {open ? '▾' : '▸'}
        </span>
        <span>{title}</span>
        {!open && summary && <span className="text-aux font-normal text-mist">{summary}</span>}
      </button>
    </Heading>
  );
}
