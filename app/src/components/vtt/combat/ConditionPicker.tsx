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
  const step =
    'flex h-11 w-11 items-center justify-center rounded-md border border-line-strong bg-slate text-bone hover:bg-slate-hover disabled:opacity-40';
  const names = active.map((k) => CONDITIONS.find((c) => c.key === k)?.name ?? k);
  return (
    <div className="space-y-2">
      <p className="text-aux text-mist">{names.length > 0 ? `Active: ${names.join(', ')}.` : 'No conditions.'}</p>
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
              className={`min-h-11 rounded-md border px-3 text-aux ${
                on ? 'border-teal bg-teal font-semibold text-ink' : 'border-line-strong bg-slate text-bone hover:bg-slate-hover'
              }`}
            >
              {on ? `${c.name} (on)` : c.name}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-aux">
        <span>Exhaustion</span>
        <button type="button" className={step} aria-label="Decrease exhaustion" disabled={exhaustion <= 0} onClick={() => onExhaustion(exhaustion - 1)}>
          -
        </button>
        <span className="num w-4 text-center">{exhaustion}</span>
        <button type="button" className={step} aria-label="Increase exhaustion" disabled={exhaustion >= EXHAUSTION_MAX} onClick={() => onExhaustion(exhaustion + 1)}>
          +
        </button>
        {exhaustion > 0 && <span className="text-mist">{exhaustionSummary(exhaustion)}</span>}
      </div>
    </div>
  );
}
