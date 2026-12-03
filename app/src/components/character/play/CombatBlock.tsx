'use client';

import { useState } from 'react';
import { formatModifier } from '@/lib/dnd';
import type { computeArmorClass } from '@/lib/inventory';
import { formatSenses, parseSenses } from '@/lib/senses';
import { concentrationAfterDamage } from '@/lib/concentration';
import { applyDamage, applyHealing, type ComputedSheet } from '@/lib/sheet';
import type { CharacterPatch } from '@/lib/useCharacter';
import type { CharacterRow } from '@/lib/types';
import { MathLine, mathText, RollButton, type Roller } from './RollButton';
import { btn, numInput as input } from './styles';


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
    <div className="flex items-center gap-2 text-aux">
      <span className="w-24 text-mist">{name}</span>
      <div role="group" aria-label={name} className="flex gap-1">
        {[1, 2, 3].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`${name === 'Successes' ? 'Success' : 'Failure'} ${n}`}
            aria-pressed={n <= value}
            onClick={() => onSet(n === value ? n - 1 : n)}
            className="flex h-11 w-11 items-center justify-center md:h-8 md:w-8"
          >
            <span
              aria-hidden
              className={`h-5 w-5 rounded-full border-2 ${
                n <= value
                  ? name === 'Successes'
                    ? 'border-teal bg-teal'
                    : 'border-danger-soft bg-danger'
                  : 'border-line-strong bg-transparent'
              }`}
            />
          </button>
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
  const [concNote, setConcNote] = useState<string | null>(null);
  const amount = parseInt0(amountText, 1, 9999);
  const sensesText = formatSenses(parseSenses(character.senses));

  async function commit(patch: CharacterPatch) {
    const { error: err } = await save(patch);
    setError(err);
  }

  function damage() {
    if (amount === null) return;
    const next = applyDamage({ current: character.hit_points_current, temp: character.hit_points_temp }, amount);
    setAmountText('');
    const patch: CharacterPatch = { hit_points_current: next.current, hit_points_temp: next.temp };
    // Concentration is checked on the HP that were actually lost, not on what temporary HP absorbed.
    const lost = character.hit_points_current - next.current;
    if (character.concentrating_on) {
      const c = concentrationAfterDamage(next.current, lost);
      if (c.ends) {
        patch.concentrating_on = null;
        setConcNote(`Dropped to 0 HP: concentration on ${character.concentrating_on} ended.`);
      } else if (c.dc !== null) {
        setConcNote(`Concentration on ${character.concentrating_on}: make a Constitution save, DC ${c.dc}. End it in the Concentration block if you fail.`);
      } else setConcNote(null);
    }
    void commit(patch);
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
    <section className="panel p-4">
      <h2 className="mb-2 text-section">Combat</h2>
      <div className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-aux">
        <span title={mathText(armorClass.computed, false)}>
          Armor Class{' '}
          {armorPending ? (
            <span className="num text-mist" title="Equipment is still loading or failed to load">
              ...
            </span>
          ) : (
            <span className="num font-semibold">{armorClass.computed.total}</span>
          )}
          {!armorPending && <MathLine c={armorClass.computed} show={showMath} signed={false} />}
          {armorClass.conflict && (
            <span role="status" className="ml-2 text-aux font-semibold text-danger-soft">
              {armorClass.conflict === 'armor' ? 'Two armors equipped' : 'Two shields equipped'}
            </span>
          )}
        </span>
        <span>
          Speed <span className="num font-semibold">{character.speed}</span>
        </span>
        {sensesText && (
          <span>
            Senses <span className="font-mono">{sensesText}</span>
          </span>
        )}
        <span title={mathText(sheet.proficiencyBonus)}>
          Proficiency Bonus <span className="num font-semibold">{formatModifier(sheet.proficiencyBonus.total)}</span>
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

      <div className="mb-2 text-aux">
        Hit Points{' '}
        <span className="num text-body font-semibold" data-testid="hp">
          {character.hit_points_current} / {character.hit_points_max}
        </span>
        {character.hit_points_temp > 0 && <span className="ml-2 text-mist">+{character.hit_points_temp} temp</span>}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-aux text-mist">
          Amount
          <input
            type="text"
            inputMode="numeric"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            className={input}
          />
        </label>
        <button type="button" className={btn} disabled={amount === null} onClick={damage}>
          Damage
        </button>
        <button type="button" className={btn} disabled={amount === null} onClick={heal}>
          Heal
        </button>
        <label className="flex items-center gap-2 text-aux text-mist sm:ml-2">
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
      {concNote && (
        <p role="status" className="mt-2 text-aux text-bone" data-testid="concentration-note">
          {concNote}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-aux text-danger-soft">
          {error}
        </p>
      )}
    </section>
  );
}
