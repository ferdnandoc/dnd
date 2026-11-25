'use client';

import { useState } from 'react';
import { formatModifier } from '@/lib/dnd';
import type { computeArmorClass } from '@/lib/inventory';
import { applyDamage, applyHealing, type ComputedSheet } from '@/lib/sheet';
import type { CharacterPatch } from '@/lib/useCharacter';
import type { CharacterRow } from '@/lib/types';
import { MathLine, mathText, RollButton, type Roller } from './RollButton';

const btn = 'rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-sm hover:bg-zinc-800 disabled:opacity-50';
const input = 'w-20 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-sm';

function parseInt0(text: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(text.trim())) return null;
  const n = Number(text);
  return n >= min && n <= max ? n : null;
}

function DeathMarkers({
  name,
  value,
  onSet,
}: {
  name: 'Successes' | 'Failures';
  value: number;
  onSet: (n: number) => void;
}) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="w-20 text-zinc-400">{name}</span>
      <div role="group" aria-label={name} className="flex gap-1.5">
        {[1, 2, 3].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`${name === 'Successes' ? 'Success' : 'Failure'} ${n}`}
            aria-pressed={n <= value}
            onClick={() => onSet(n === value ? n - 1 : n)}
            className={`h-5 w-5 rounded-full border ${
              n <= value
                ? name === 'Successes'
                  ? 'border-emerald-400 bg-emerald-500'
                  : 'border-red-400 bg-red-500'
                : 'border-zinc-600 bg-transparent'
            }`}
          />
        ))}
      </div>
    </div>
  );
}

export function CombatBlock({
  character,
  armorClass,
  armorPending,
  sheet,
  roller,
  showMath,
  save,
}: {
  character: CharacterRow;
  armorClass: ReturnType<typeof computeArmorClass>;
  armorPending: boolean;
  sheet: ComputedSheet;
  roller: Roller;
  showMath: boolean;
  save: (patch: CharacterPatch) => Promise<{ error: string | null }>;
}) {
  const [amountText, setAmountText] = useState('');
  const [tempText, setTempText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const amount = parseInt0(amountText, 1, 9999);

  async function commit(patch: CharacterPatch) {
    const { error: err } = await save(patch);
    setError(err);
  }

  function damage() {
    if (amount === null) return;
    const next = applyDamage({ current: character.hit_points_current, temp: character.hit_points_temp }, amount);
    setAmountText('');
    void commit({ hit_points_current: next.current, hit_points_temp: next.temp });
  }

  function heal() {
    if (amount === null) return;
    const next = applyHealing({ current: character.hit_points_current, max: character.hit_points_max }, amount);
    setAmountText('');
    const patch: CharacterPatch = { hit_points_current: next };
    // Coming back from 0 HP ends the death saves.
    if (character.hit_points_current === 0 && next > 0) {
      patch.death_save_successes = 0;
      patch.death_save_failures = 0;
    }
    void commit(patch);
  }

  function commitTemp() {
    const n = tempText === null ? null : parseInt0(tempText, 0, 9999);
    setTempText(null);
    if (n !== null && n !== character.hit_points_temp) void commit({ hit_points_temp: n });
  }

  return (
    <section className="rounded-md border border-zinc-800 p-3">
      <h2 className="mb-2 text-sm font-medium text-zinc-300">Combat</h2>
      <div className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <span title={mathText(armorClass.computed, false)}>
          Armor Class{' '}
          {armorPending ? (
            <span className="font-mono text-zinc-500" title="Equipment is still loading or failed to load">
              ...
            </span>
          ) : (
            <span className="font-mono">{armorClass.computed.total}</span>
          )}
          {!armorPending && <MathLine c={armorClass.computed} show={showMath} signed={false} />}
          {armorClass.conflict && (
            <span role="status" className="ml-2 text-xs text-amber-400">
              {armorClass.conflict === 'armor' ? 'Two armors equipped' : 'Two shields equipped'}
            </span>
          )}
        </span>
        <span>
          Speed <span className="font-mono">{character.speed}</span>
        </span>
        <span title={mathText(sheet.proficiencyBonus)}>
          Proficiency Bonus <span className="font-mono">{formatModifier(sheet.proficiencyBonus.total)}</span>
          <MathLine c={sheet.proficiencyBonus} show={showMath} />
        </span>
      </div>

      <div className="mb-3">
        <RollButton
          label="Initiative"
          value={formatModifier(sheet.initiative.total)}
          title={mathText(sheet.initiative)}
          outcome={roller.last}
          myKey="initiative"
          disabled={roller.pending}
          onRoll={(e) => void roller.rollD20('initiative', 'Initiative', sheet.initiative.total, e)}
        />
        <MathLine c={sheet.initiative} show={showMath} />
      </div>

      <div className="mb-2 text-sm">
        Hit Points{' '}
        <span className="font-mono text-base" data-testid="hp">
          {character.hit_points_current} / {character.hit_points_max}
        </span>
        {character.hit_points_temp > 0 && <span className="ml-2 text-zinc-400">+{character.hit_points_temp} temp</span>}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          type="text"
          inputMode="numeric"
          aria-label="Amount"
          placeholder="Amount"
          value={amountText}
          onChange={(e) => setAmountText(e.target.value)}
          className={input}
        />
        <button type="button" className={btn} disabled={amount === null} onClick={damage}>
          Damage
        </button>
        <button type="button" className={btn} disabled={amount === null} onClick={heal}>
          Heal
        </button>
        <label className="ml-2 flex items-center gap-1.5 text-sm text-zinc-400">
          Temp HP
          <input
            type="text"
            inputMode="numeric"
            value={tempText ?? String(character.hit_points_temp)}
            onChange={(e) => setTempText(e.target.value)}
            onBlur={commitTemp}
            className={input}
          />
        </label>
      </div>

      <div className="flex flex-col gap-1.5">
        <DeathMarkers
          name="Successes"
          value={character.death_save_successes}
          onSet={(n) => void commit({ death_save_successes: n })}
        />
        <DeathMarkers
          name="Failures"
          value={character.death_save_failures}
          onSet={(n) => void commit({ death_save_failures: n })}
        />
        <div className="mt-1">
          <RollButton
            label="Death save"
            value="d20"
            outcome={roller.last}
            myKey="death"
            disabled={roller.pending}
            onRoll={(e) => void roller.rollD20('death', 'Death save', 0, e)}
          />
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-400">
          {error}
        </p>
      )}
    </section>
  );
}
