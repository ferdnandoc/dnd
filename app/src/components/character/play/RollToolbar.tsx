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
    <div className="flex flex-wrap items-center gap-4 rounded-md border border-zinc-800 p-2 text-sm">
      <div className="inline-flex overflow-hidden rounded-md border border-zinc-700" role="group" aria-label="Roll mode">
        {MODES.map(({ mode, label }) => (
          <button
            key={mode}
            type="button"
            aria-pressed={roller.mode === mode}
            onClick={() => roller.setMode(mode)}
            className={`px-3 py-1 ${roller.mode === mode ? 'bg-zinc-100 text-zinc-900' : 'bg-zinc-900 hover:bg-zinc-800'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-1.5">
        <input type="checkbox" checked={roller.secret} onChange={(e) => roller.setSecret(e.target.checked)} />
        Secret
      </label>
      <label className="flex items-center gap-1.5">
        <input type="checkbox" role="switch" checked={showMath} onChange={(e) => onShowMath(e.target.checked)} />
        Show math
      </label>
    </div>
  );
}
