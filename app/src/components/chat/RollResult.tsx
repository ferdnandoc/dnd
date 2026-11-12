'use client';

import type { RollPayload, RolledTerm } from '@/lib/dice';

function termLabel(term: RolledTerm, index: number): string {
  const sign = term.sign === -1 ? '-' : index === 0 ? '' : '+';
  if (term.type === 'const') return `${sign}${term.value}`;
  const keep = term.keep ? `k${term.keep.mode}${term.keep.n}` : '';
  return `${sign}${term.count}d${term.sides}${keep}`;
}

function DieValue({ value, kept, sides }: { value: number; kept: boolean; sides: number }) {
  if (!kept) return <span className="text-zinc-600 line-through">{value}</span>;
  if (sides === 20 && value === 20) return <span className="font-semibold text-emerald-400">{value}</span>;
  if (sides === 20 && value === 1) return <span className="font-semibold text-red-400">{value}</span>;
  return <span>{value}</span>;
}

export function RollResult({ roll }: { roll: RollPayload }) {
  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className="text-2xl font-semibold text-zinc-100">{roll.total}</span>
        <span className="text-xs text-zinc-500">{roll.expression}</span>
      </div>
      <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-zinc-400">
        {roll.terms.map((term, i) =>
          term.type === 'dice' ? (
            <span key={i}>
              <span className="text-zinc-500">{termLabel(term, i)} </span>[
              {term.rolls.map((value, j) => (
                <span key={j}>
                  {j > 0 && ', '}
                  <DieValue value={value} kept={term.kept[j] ?? true} sides={term.sides} />
                </span>
              ))}
              ]
            </span>
          ) : null,
        )}
      </div>
    </div>
  );
}
