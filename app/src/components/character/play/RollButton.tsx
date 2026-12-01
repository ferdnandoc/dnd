'use client';

import type { Computed } from '@/lib/sheet';
import { describeParts } from '@/lib/sheet';
import type { RollPayload } from '@/lib/dice';
import type { RollOutcome, useSheetRoller } from '@/lib/useSheetRoller';

export type Roller = ReturnType<typeof useSheetRoller>;

// The math for a value, or undefined when it has no parts (nothing to explain).
export function mathText(c: Computed, signed = true): string | undefined {
  return c.parts.length === 0 ? undefined : describeParts(c, { signed });
}

export function MathLine({ c, show, signed = true }: { c: Computed; show: boolean; signed?: boolean }) {
  const text = show ? mathText(c, signed) : undefined;
  return text ? <div className="text-[11px] text-zinc-400">{text}</div> : null;
}

export function OutcomeDice({ roll }: { roll: RollPayload }) {
  const dice = roll.terms.filter((t) => t.type === 'dice');
  return (
    <>
      {dice.map((term, i) => (
        <span key={i} className="ml-1">
          [
          {term.rolls.map((value, j) => (
            <span key={j}>
              {j > 0 && ', '}
              {(term.kept[j] ?? true) ? value : <span className="text-zinc-400 line-through">{value}</span>}
            </span>
          ))}
          ]
        </span>
      ))}
    </>
  );
}

export function RollButton({
  label,
  value,
  title,
  outcome,
  myKey,
  onRoll,
  disabled,
  ariaLabel,
}: {
  label: string;
  value: string;
  title?: string;
  outcome: RollOutcome | null;
  myKey: string;
  onRoll: (e: React.MouseEvent) => void;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  const mine = outcome?.key === myKey ? outcome : null;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        title={title}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={onRoll}
        className="inline-flex items-center gap-2 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-sm hover:bg-zinc-800 disabled:opacity-50"
      >
        <span>{label}</span>
        <span className="font-mono text-zinc-300">{value}</span>
      </button>
      {mine && 'error' in mine && (
        <span role="alert" className="text-xs text-red-400">
          {mine.error}
        </span>
      )}
      {mine && 'roll' in mine && (
        <span className="text-sm font-semibold text-zinc-100" data-testid="roll-outcome">
          {mine.roll.total}
          <span className="font-normal text-zinc-400">
            <OutcomeDice roll={mine.roll} />
          </span>
        </span>
      )}
    </span>
  );
}
