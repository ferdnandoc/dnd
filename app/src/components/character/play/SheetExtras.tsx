'use client';

import { useState } from 'react';
import { CONDITIONS, parseConditions, toggleCondition, type ConditionKey } from '@/lib/combat';
import type { CharacterRow } from '@/lib/types';
import type { CharacterPatch } from '@/lib/useCharacter';
import { btn, input } from './styles';

const MAX_DEFENSES = 500;

/** Heroic inspiration, active conditions and resistances/defenses of the sheet header. */
export function SheetExtras({
  character,
  save,
}: {
  character: CharacterRow;
  save: (patch: CharacterPatch) => Promise<{ error: string | null }>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [defenses, setDefenses] = useState<string | null>(null);
  const active = parseConditions(character.conditions);
  const available = CONDITIONS.filter((c) => !active.includes(c.key));

  const commit = async (patch: CharacterPatch) => setError((await save(patch)).error);
  const nameOf = (k: ConditionKey) => CONDITIONS.find((c) => c.key === k)?.name ?? k;

  return (
    <section aria-label="Status" className="panel flex flex-col gap-2 p-4 text-aux">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={character.heroic_inspiration}
          onClick={() => void commit({ heroic_inspiration: !character.heroic_inspiration })}
          className={`${btn} ${character.heroic_inspiration ? 'border-teal bg-teal font-semibold text-ink' : ''}`}
        >
          {character.heroic_inspiration ? 'Heroic Inspiration (on)' : 'Heroic Inspiration'}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-mist">Conditions</span>
        {active.length === 0 && <span className="text-mist">None</span>}
        {active.map((k) => (
          <button
            key={k}
            type="button"
            aria-label={`Remove ${nameOf(k)}`}
            title="Remove"
            onClick={() => void commit({ conditions: toggleCondition(active, k) })}
            className="min-h-11 rounded-md border border-teal px-3 text-bone md:min-h-8"
          >
            {nameOf(k)} x
          </button>
        ))}
        {available.length > 0 && (
          <select
            aria-label="Add condition"
            value=""
            onChange={(e) => {
              if (e.target.value) void commit({ conditions: toggleCondition(active, e.target.value as ConditionKey) });
            }}
            className="min-h-11 rounded-md border border-line bg-slate px-2 md:min-h-8"
          >
            <option value="">Add condition...</option>
            {available.map((c) => (
              <option key={c.key} value={c.key}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </div>
      <label className="flex flex-wrap items-center gap-2 text-mist">
        Resistances & defenses
        <input
          type="text"
          maxLength={MAX_DEFENSES}
          value={defenses ?? character.defenses}
          placeholder="Resist fire, advantage vs. charm..."
          onChange={(e) => setDefenses(e.target.value)}
          onBlur={() => {
            const next = defenses;
            setDefenses(null);
            if (next !== null && next !== character.defenses) void commit({ defenses: next });
          }}
          className={`${input} min-w-0 flex-1 text-bone`}
        />
      </label>
      {error && (
        <p role="alert" className="text-danger-soft">
          {error}
        </p>
      )}
    </section>
  );
}
