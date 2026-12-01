'use client';

import type { RollMode } from '@/lib/sheetRolls';
import type { Roller } from './RollButton';

const MODES: { mode: RollMode; label: string }[] = [
  { mode: 'normal', label: 'Normal' },
  { mode: 'advantage', label: 'Advantage' },
  { mode: 'disadvantage', label: 'Disadvantage' },
];

export function RollToolbar({
  roller,
  showMath,
  onShowMath,
}: {
  roller: Roller;
  showMath: boolean;
  onShowMath: (v: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-md border border-line p-3 text-aux">
      <div className="inline-flex overflow-hidden rounded-md border border-line-strong" role="group" aria-label="Roll mode">
        {MODES.map(({ mode, label }) => (
          <button
            key={mode}
            type="button"
            aria-pressed={roller.mode === mode}
            onClick={() => roller.setMode(mode)}
            className={`min-h-11 px-3 py-1 md:min-h-9 ${roller.mode === mode ? 'bg-teal text-ink font-semibold' : 'bg-ink text-bone hover:bg-slate-hover'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <label className="flex min-h-11 items-center gap-2 md:min-h-9">
        <input type="checkbox" className="h-5 w-5" checked={roller.secret} onChange={(e) => roller.setSecret(e.target.checked)} />
        Secret
      </label>
      <label className="flex min-h-11 items-center gap-2 md:min-h-9">
        <input type="checkbox" role="switch" className="h-5 w-5" checked={showMath} onChange={(e) => onShowMath(e.target.checked)} />
        Show math
      </label>
    </div>
  );
}
