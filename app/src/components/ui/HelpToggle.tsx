'use client';

import { useId, useState, type ReactNode } from 'react';

const helpButton =
  'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line-strong text-aux font-semibold text-mist hover:bg-slate-hover hover:text-bone focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal';

/** The "?" button alone, for rows where the help text is placed by the caller. */
export function HelpButton({
  open,
  onToggle,
  controls,
  label = 'Help',
}: {
  open: boolean;
  onToggle: () => void;
  controls: string;
  label?: string;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      aria-label={label}
      title={open ? 'Hide help' : 'Show help'}
      onClick={onToggle}
      className={`${helpButton} ${open ? 'bg-slate-hover text-bone' : ''}`}
    >
      ?
    </button>
  );
}

/**
 * Help text folded behind a "?" button. Closed by default; the button is a real button (Tab, Enter, Space)
 * with aria-expanded. The text takes room in the layout only while open.
 */
export function HelpToggle({
  children,
  label,
  className = '',
  tone = 'text-mist',
}: {
  children: ReactNode;
  /** Accessible name of the button, e.g. "Help: Walls". */
  label?: string;
  className?: string;
  tone?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={className}>
      <HelpButton open={open} onToggle={() => setOpen((o) => !o)} controls={id} label={label} />
      <p id={id} hidden={!open} className={`mt-1 text-aux ${tone}`}>
        {children}
      </p>
    </div>
  );
}
