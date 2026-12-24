'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Notice } from '@/components/ui/Notice';
import { SoundtrackLibrary } from './SoundtrackLibrary';
import { useSoundtrack } from './SoundtrackProvider';

/** The control in the header of a page. While it is there, the floating one of the layout is not. */
export function SoundtrackHeaderControl() {
  const claimControl = useSoundtrack()?.claimControl;
  useEffect(() => claimControl?.(), [claimControl]);
  return <SoundtrackControl opens="down" />;
}

/**
 * The Music button and its panel. Everyone has their own volume and mute, kept on the device; the game
 * master also gets the library and the controls of the table.
 */
export function SoundtrackControl({ opens }: { opens: 'up' | 'down' }) {
  const music = useSoundtrack();
  const [open, setOpen] = useState(false);
  // Mounted on first use, then kept: an upload goes on while the panel is closed.
  const [used, setUsed] = useState(false);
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

  if (!music) return null;
  const { now, blocked, failed, own, setOwn, isDm } = music;
  const status = !now ? 'off' : failed ? 'not available here' : !now.playing ? 'paused' : blocked ? 'click to hear' : own.muted ? 'muted' : 'playing';
  const on = status === 'playing';

  return (
    <div ref={boxRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setOpen((o) => !o);
          setUsed(true);
        }}
        className={`inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-md border bg-slate px-3 py-1 text-aux font-semibold hover:bg-slate-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal md:min-h-9 ${
          blocked ? 'border-ember text-ember' : on ? 'border-teal text-teal' : 'border-line-strong text-bone'
        }`}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M9 18V5l11-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zM20 16a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
        Music<span className={now ? 'font-normal' : 'sr-only'}> {status}</span>
      </button>
      <section
        id={id}
        aria-label="Music"
        hidden={!open}
        className={`panel absolute z-40 max-h-[calc(100dvh-6rem)] w-80 max-w-[calc(100vw-1.5rem)] space-y-4 overflow-y-auto p-4 ${
          opens === 'down' ? 'right-0 top-full mt-1' : 'bottom-full left-0 mb-1'
        }`}
      >
        {used && (
          <>
            {isDm && <SoundtrackLibrary />}
            <div className="space-y-2">
              <h2 className="text-section">On this device</h2>
              {!isDm && (
                <p className="text-aux text-mist" role="status">
                  {!now ? 'The game master is not playing music.' : now.playing ? 'The game master is playing music.' : 'The game master paused the music.'}
                </p>
              )}
              {blocked && <Notice tone="info">Your browser waits for a click before it plays sound. Click anywhere on the page.</Notice>}
              {failed && <Notice tone="error">This device could not play the track. Check your connection, or ask the game master for an MP3.</Notice>}
              <label className="flex flex-col gap-1 text-aux text-mist">
                Music volume
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(own.volume * 100)}
                  onChange={(e) => setOwn({ ...own, volume: Number(e.target.value) / 100, muted: false })}
                  className="h-8 w-full accent-teal"
                />
              </label>
              <label className="flex flex-col gap-1 text-aux text-mist">
                Attack and spell sounds
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(own.effects * 100)}
                  onChange={(e) => setOwn({ ...own, effects: Number(e.target.value) / 100, muted: false })}
                  className="h-8 w-full accent-teal"
                />
              </label>
              <button
                type="button"
                role="switch"
                aria-checked={own.muted}
                onClick={() => setOwn({ ...own, muted: !own.muted })}
                className="inline-flex min-h-11 items-center gap-2 rounded text-aux text-bone hover:text-teal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal md:min-h-9"
              >
                <span aria-hidden className={`relative h-5 w-9 rounded-full ${own.muted ? 'bg-teal' : 'bg-line-strong'}`}>
                  <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-ink transition-[left] ${own.muted ? 'left-[1.125rem]' : 'left-0.5'}`} />
                </span>
                Mute for me
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
