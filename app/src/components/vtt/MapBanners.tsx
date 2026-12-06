'use client';

import { useEffect, useState } from 'react';
import { mapBanners, mapHintsKey } from '@/lib/firstSession';
import { HelpButton } from '@/components/ui/HelpToggle';

const small =
  'inline-flex min-h-10 items-center rounded-md border border-line-strong bg-ink px-3 text-aux font-semibold text-bone hover:bg-slate-hover';

/**
 * Game master strips above the board: first-open tips (dismissible) and the fog warning, which
 * stays while fog is on and nothing is revealed. Ember marks what only the game master controls (fog).
 */
export function MapBanners({
  mapId,
  tokens,
  fogEnabled,
  revealedCells,
  onAddTokens,
  onReveal,
  onStartCombat,
}: {
  mapId: string;
  tokens: number;
  fogEnabled: boolean;
  revealedCells: number;
  onAddTokens: () => void;
  onReveal: () => void;
  onStartCombat: () => void;
}) {
  const [hintsDismissed, setHintsDismissed] = useState(false);
  const [fogHelp, setFogHelp] = useState(false);
  useEffect(() => {
    try {
      setHintsDismissed(localStorage.getItem(mapHintsKey(mapId)) === '1');
    } catch {
      // storage blocked: tips stay until the first token exists
    }
  }, [mapId]);

  const b = mapBanners({ isDm: true, tokens, fogEnabled, revealedCells });
  const dismiss = () => {
    setHintsDismissed(true);
    try {
      localStorage.setItem(mapHintsKey(mapId), '1');
    } catch {
      // ignore
    }
  };

  const showHints = b.dmHints && !hintsDismissed;
  if (!showHints && !b.dmFogWarning) return null;

  return (
    <div className="flex shrink-0 flex-col gap-2">
      {showHints && (
        <section aria-label="Tips" className="flex flex-wrap items-center gap-x-3 gap-y-2 panel-bar px-3 py-2">
          <p className="min-w-0 flex-1 basis-60 text-aux">Add tokens, reveal the area players can see, then set up combat.</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={onAddTokens} className={small}>
              Add tokens
            </button>
            <button type="button" onClick={onReveal} className={small}>
              Reveal area
            </button>
            <button type="button" onClick={onStartCombat} className={small}>
              Set up combat
            </button>
            <button type="button" onClick={dismiss} className="inline-flex min-h-10 items-center rounded-md px-2 text-aux text-mist hover:text-bone">
              Dismiss
            </button>
          </div>
        </section>
      )}
      {b.dmFogWarning && (
        <div role="status" className="rounded-md border border-ember/50 bg-slate px-3 py-1.5 text-aux text-ember">
          <div className="flex items-center gap-2">
            <span>Nothing revealed yet</span>
            <HelpButton open={fogHelp} onToggle={() => setFogHelp((o) => !o)} controls="fog-help" label="Help: fog" />
          </div>
          <p id="fog-help" hidden={!fogHelp} className="mt-1">
            Players see nothing until you reveal an area.
          </p>
        </div>
      )}
    </div>
  );
}

/** Players, fog on, nothing revealed: say why the map is black. */
export function PlayerBlankNotice() {
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-4">
      <p role="status" className="max-w-xs rounded-md border border-line-strong bg-ink px-4 py-3 text-center text-body text-bone">
        The game master has not revealed this area yet.
      </p>
    </div>
  );
}
