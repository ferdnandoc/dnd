'use client';

import { RULESET_LABEL, RULESETS, type Ruleset } from '@/lib/compendium/kinds';

import type { RulesetChoice } from '@/lib/creator/rulesetPref';

export type { RulesetChoice };

/**
 * Filter of the pick lists by where an entry comes from: SRD, 5e (2014 rules) or 5.5e (2024 rules).
 * Only the rulesets that have something to pick are offered. With a single one there is nothing to
 * choose, so the control is not drawn.
 */
export function RulesetFilter({
  available,
  value,
  onChange,
}: {
  available: Ruleset[];
  value: RulesetChoice;
  onChange: (v: RulesetChoice) => void;
}) {
  if (available.length < 2) return null;
  const choices: RulesetChoice[] = ['all', ...RULESETS.filter((r) => available.includes(r))];
  return (
    <div role="radiogroup" aria-label="Show entries from" className="mb-4 flex flex-wrap items-center gap-2">
      <span className="text-aux text-mist">Rules edition</span>
      {choices.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          title={c === '5e' ? '2014 rules' : c === '5.5e' ? '2024 rules' : undefined}
          onClick={() => onChange(c)}
          className={`min-h-11 rounded border px-3 text-aux focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal ${
            value === c ? 'border-teal bg-slate text-bone' : 'border-line text-mist hover:border-line-strong'
          }`}
        >
          {c === 'all' ? 'All' : RULESET_LABEL[c]}
        </button>
      ))}
    </div>
  );
}
