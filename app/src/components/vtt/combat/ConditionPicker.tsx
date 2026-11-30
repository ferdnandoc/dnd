'use client';

import { CONDITIONS, EXHAUSTION_MAX, exhaustionSummary, type ConditionKey } from '@/lib/combat';

export function ConditionPicker({
  active,
  exhaustion,
  onToggle,
  onExhaustion,
}: {
  active: readonly ConditionKey[];
  exhaustion: number;
  onToggle: (key: ConditionKey) => void;
  onExhaustion: (level: number) => void;
}) {
  const step = 'flex h-10 w-10 items-center justify-center rounded bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40';
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {CONDITIONS.map((c) => {
          const on = active.includes(c.key);
          return (
            <button
              key={c.key}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(c.key)}
              title={c.includesIncapacitated ? `${c.summary} (includes Incapacitated)` : c.summary}
              className={`min-h-10 rounded px-2.5 text-xs ${on ? 'bg-amber-600 text-white' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}`}
            >
              {c.name}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2 text-sm">
        <span>Exhaustion</span>
        <button type="button" className={step} aria-label="Decrease exhaustion" disabled={exhaustion <= 0} onClick={() => onExhaustion(exhaustion - 1)}>
          -
        </button>
        <span className="w-4 text-center tabular-nums">{exhaustion}</span>
        <button type="button" className={step} aria-label="Increase exhaustion" disabled={exhaustion >= EXHAUSTION_MAX} onClick={() => onExhaustion(exhaustion + 1)}>
          +
        </button>
        {exhaustion > 0 && <span className="text-xs text-zinc-400">{exhaustionSummary(exhaustion)}</span>}
      </div>
    </div>
  );
}
