'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { describeFailureNow } from '@/lib/formMessages';
import { useSafety } from './SafetyProvider';

/** The control in the header of a page. While it is there, the floating one of the layout is not. */
export function SafetyHeaderControl() {
  const claimControl = useSafety()?.claimControl;
  useEffect(() => claimControl?.(), [claimControl]);
  return <SafetyControl opens="down" />;
}

/** The button everyone has to pause the game, and its small panel. It also says when the game is paused. */
export function SafetyControl({ opens }: { opens: 'up' | 'down' }) {
  const safety = useSafety();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    // Capture phase, like the tool rail: the Esc of the board must see it as handled.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if ((e.target as Element | null)?.closest?.('[role="alertdialog"], dialog')) return;
      e.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  if (!safety) return null;
  const { campaignId, isDm, pausedAt, pause, resume } = safety;
  const paused = pausedAt !== null;

  const run = async (action: typeof pause, failureText: (failure: { code?: string; message?: string }) => string) => {
    setPending(true);
    setError(null);
    const failure = await action();
    setPending(false);
    if (failure) setError(failureText(failure));
    else setOpen(false);
  };

  return (
    <div ref={boxRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setOpen((o) => !o);
          setError(null);
        }}
        className={`inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-md border px-3 py-1 text-aux font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal md:min-h-9 ${
          paused ? 'border-bone bg-bone text-ink' : 'border-line-strong bg-slate text-bone hover:bg-slate-hover'
        }`}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <circle cx="12" cy="12" r="9" />
          <path d="M10 9v6M14 9v6" />
        </svg>
        {paused ? 'Game paused' : 'Pause game'}
      </button>
      <section
        id={id}
        aria-label="Pause the game"
        hidden={!open}
        className={`panel absolute z-40 w-72 max-w-[calc(100vw-1.5rem)] space-y-3 p-4 ${opens === 'down' ? 'right-0 top-full mt-1' : 'bottom-full left-0 mb-1'}`}
      >
        <p className="text-aux text-bone">
          {!paused
            ? 'Something uncomfortable? Everyone sees that the game is paused. Nobody at the table sees who asked, and nobody has to explain.'
            : isDm
              ? 'Resume when everyone is ready.'
              : 'The game master resumes when everyone is ready.'}
        </p>
        {error && <Notice tone="error">{error}</Notice>}
        {!paused && (
          <Button
            className="w-full"
            loading={pending}
            onClick={() => void run(pause, () => 'Could not pause the game. Try again, or say it to the table.')}
          >
            {pending ? 'Pausing...' : 'Pause for everyone'}
          </Button>
        )}
        {paused && isDm && (
          <Button className="w-full" loading={pending} onClick={() => void run(resume, (failure) => describeFailureNow(failure, 'resume the game'))}>
            {pending ? 'Resuming...' : 'Resume the game'}
          </Button>
        )}
        <Link
          href={`/campaigns/${campaignId}/safety`}
          onClick={() => setOpen(false)}
          className="inline-flex min-h-11 items-center text-aux font-semibold text-teal underline underline-offset-2 hover:text-teal-hover md:min-h-9"
        >
          Lines and veils of this table
        </Link>
      </section>
    </div>
  );
}
