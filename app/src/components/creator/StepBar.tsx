import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/Button';

type Props<S extends string> = {
  steps: readonly S[];
  current: S;
  labels: Record<S, string>;
  isDone: (s: S) => boolean;
  isAvailable: (s: S) => boolean;
  /** A step that can be left empty: it never asks for attention. */
  isOptional?: (s: S) => boolean;
  onGo: (s: S) => void;
  /** Null on the first step. */
  onPrev: (() => void) | null;
  /** Null on the last step (the review shows `saveButton` instead). */
  onNext: (() => void) | null;
  canNext: boolean;
  nextLabel: string;
  /** What is missing on this step; shown as an alert when Next was pressed too early. */
  missingText: string | null;
  saveButton?: ReactNode;
};

/** The step navigation, stuck to the bottom of the window on every step. */
export function StepBar<S extends string>({
  steps,
  current,
  labels,
  isDone,
  isAvailable,
  isOptional,
  onGo,
  onPrev,
  onNext,
  canNext,
  nextLabel,
  missingText,
  saveButton,
}: Props<S>) {
  return (
    <div className="sticky bottom-0 z-20 -mx-4 mt-8 border-t border-line bg-ink px-4 py-2 sm:-mx-6 sm:px-6">
      {missingText && (
        <p role="alert" className="mb-2 text-aux text-danger-soft">
          {missingText}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <nav aria-label="Creator steps" className="order-2 min-w-0 basis-full sm:order-none sm:flex-1 sm:basis-0">
          <ol className="relative flex gap-1 overflow-x-auto p-0.5">
            {steps.map((s, i) => {
              const isCurrent = s === current;
              const ok = isAvailable(s);
              const done = s !== 'review' && isDone(s);
              const optional = isOptional?.(s) ?? false;
              const warn = ok && !done && !isCurrent && !optional && s !== 'review';
              return (
                <li key={s} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => onGo(s)}
                    disabled={!ok}
                    aria-current={isCurrent ? 'step' : undefined}
                    aria-label={`${labels[s]}${!ok ? ' (locked)' : done && !isCurrent ? ' (done)' : warn ? ' (needs attention)' : optional && !done ? ' (optional)' : ''}`}
                    className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md px-3 text-aux focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal ${
                      isCurrent ? 'bg-slate font-semibold text-bone ring-1 ring-teal' : ok ? 'text-bone hover:bg-slate-hover' : 'text-mist opacity-60'
                    }`}
                  >
                    <span aria-hidden className={`num ${done && !isCurrent ? 'text-teal' : ''}`}>
                      {isCurrent ? '' : warn ? '!' : done ? '✓' : i + 1}
                    </span>
                    {isCurrent && <span aria-hidden>{labels[s]}</span>}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
        <div className="order-1 flex items-center gap-2 sm:order-none">
          <Link href="/characters" className="inline-flex min-h-11 items-center px-2 text-aux text-mist hover:text-bone">
            Cancel
          </Link>
          {onPrev && (
            <Button variant="secondary" onClick={onPrev}>
              Previous
            </Button>
          )}
          {onNext && (
            <Button onClick={onNext} aria-disabled={!canNext || undefined} className={!canNext ? 'opacity-60' : ''}>
              {nextLabel}
            </Button>
          )}
          {saveButton}
        </div>
      </div>
    </div>
  );
}
