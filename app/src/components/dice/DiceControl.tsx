'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { DICE_GROUPS, DICE_STYLES } from '@/lib/dice3d/styles';
import { useDice } from './DiceProvider';

/** The control in the header of a page. While it is there, the floating one of the layout is not. */
export function DiceHeaderControl() {
  const claimControl = useDice()?.claimControl;
  useEffect(() => claimControl?.(), [claimControl]);
  return <DiceControl opens="down" />;
}

/** Drawn once per page load, the first time the chooser opens. */
let samples: Record<string, string> = {};

/** The Dice button and its panel: turn the 3D dice on or off, and choose how one's own look. */
export function DiceControl({ opens }: { opens: 'up' | 'down' }) {
  const dice = useDice();
  const [open, setOpen] = useState(false);
  const [pictures, setPictures] = useState(samples);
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
      if ((e.target as Element | null)?.closest?.('[role="alertdialog"]')) return;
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

  useEffect(() => {
    if (!open) return;
    const missing = DICE_STYLES.filter((s) => !samples[s.id]);
    if (missing.length === 0) return;
    let stopped = false;
    import('./diceScene')
      .then(({ drawSamples }) =>
        drawSamples(
          missing,
          getComputedStyle(document.body).fontFamily,
          (style, url) => {
            samples = { ...samples, [style]: url };
            if (!stopped) setPictures(samples);
          },
          () => stopped,
        ),
      )
      .catch(() => {
        // No 3D on this device: the colors of each style stay in the place of its picture.
      });
    return () => {
      stopped = true;
    };
  }, [open]);

  if (!dice) return null;
  const { on, style, failed } = dice;

  return (
    <div ref={boxRef}>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-md border border-line-strong bg-slate px-3 py-1 text-aux font-semibold text-bone hover:bg-slate-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal md:min-h-9"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
          <path d="M12 2l9 5v10l-9 5-9-5V7l9-5zM12 7l5 9H7l5-9zM12 2v5M3 7l4 9M21 7l-4 9M12 22l-5-6M12 22l5-6" />
        </svg>
        Dice
      </button>
      <section
        id={id}
        aria-label="Dice"
        hidden={!open}
        className={`panel absolute z-40 max-h-[calc(100dvh-6rem)] w-80 max-w-[calc(100vw-1.5rem)] space-y-4 overflow-y-auto p-4 ${
          opens === 'down' ? 'right-0 top-full mt-1' : 'bottom-full left-0 mb-1'
        }`}
      >
        {open && (
          <>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={on}
                onClick={() => dice.setOn(!on)}
                className="inline-flex min-h-11 items-center gap-2 rounded text-aux text-bone hover:text-teal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal md:min-h-9"
              >
                <span aria-hidden className={`relative h-5 w-9 rounded-full ${on ? 'bg-teal' : 'bg-line-strong'}`}>
                  <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-ink transition-[left] ${on ? 'left-[1.125rem]' : 'left-0.5'}`} />
                </span>
                3D dice on this device
              </button>
              <Button variant="secondary" size="sm" disabled={!on || failed} onClick={dice.tryOut}>
                Try them
              </Button>
            </div>
            {failed && <Notice tone="error">This device could not draw the 3D dice. Rolls still work, and their results show in the table log.</Notice>}
            <p className="text-aux text-mist">Everyone at the table sees your rolls with the dice you choose.</p>
            {DICE_GROUPS.map((group) => (
              <fieldset key={group}>
                <legend className="mb-1 text-aux font-semibold text-bone">{group}</legend>
                <div className="grid grid-cols-4 gap-1">
                  {DICE_STYLES.filter((s) => s.group === group).map((s) => (
                    <label
                      key={s.id}
                      className={`flex cursor-pointer flex-col items-center gap-1 rounded-md border p-1 text-center text-xs leading-tight focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-teal ${
                        style === s.id ? 'border-teal bg-ink text-bone' : 'border-transparent text-mist hover:bg-slate-hover hover:text-bone'
                      }`}
                    >
                      <input type="radio" name={`${id}-style`} value={s.id} checked={style === s.id} onChange={() => dice.setStyle(s.id)} className="sr-only" />
                      {pictures[s.id] ? (
                        // eslint-disable-next-line @next/next/no-img-element -- a picture made in the page
                        <img src={pictures[s.id]} alt="" width={56} height={56} />
                      ) : (
                        <span aria-hidden className="m-2 h-10 w-10 rounded-full" style={{ background: `linear-gradient(135deg, ${s.colors.join(', ')})` }} />
                      )}
                      {s.name}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </>
        )}
      </section>
    </div>
  );
}
