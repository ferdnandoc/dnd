'use client';

import { useState } from 'react';
import { cleanSpellName, concentrationDc } from '@/lib/concentration';
import type { CharacterRow } from '@/lib/types';
import type { CharacterPatch } from '@/lib/useCharacter';
import { btn } from './styles';

export function ConcentrationBlock({
  character,
  conSaveBonus,
  save,
}: {
  character: CharacterRow;
  conSaveBonus: number;
  save: (patch: CharacterPatch) => Promise<{ error: string | null }>;
}) {
  const current = character.concentrating_on;
  const [name, setName] = useState('');
  const [damage, setDamage] = useState('');
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    const spell = cleanSpellName(name);
    if (!spell) return;
    const res = await save({ concentrating_on: spell });
    setError(res.error);
    if (!res.error) setName('');
  };
  const end = async () => setError((await save({ concentrating_on: null })).error);

  const dmg = Number(damage);
  const dc = damage.trim() !== '' && Number.isFinite(dmg) ? concentrationDc(dmg) : null;

  return (
    <section aria-label="Concentration" className="rounded-md border border-line p-3">
      <h3 className="mb-2 text-aux font-semibold text-mist">Concentration</h3>
      {current ? (
        <div className="flex flex-wrap items-center gap-2 text-aux">
          <span data-testid="concentrating-on">Concentrating on {current}</span>
          <button type="button" className={btn} onClick={() => void end()}>
            End concentration
          </button>
          <label className="flex items-center gap-1">
            Damage taken
            <input value={damage} onChange={(e) => setDamage(e.target.value)} inputMode="numeric" className="w-16 rounded-md border border-line bg-slate px-2 py-1" />
          </label>
          {dc !== null && (
            <span data-testid="concentration-dc">
              Constitution save DC {dc} (your bonus {conSaveBonus >= 0 ? '+' : ''}
              {conSaveBonus})
            </span>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-2 text-aux">
          <label className="flex flex-col">
            Spell
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="rounded-md border border-line bg-slate px-2 py-1" placeholder="Bless" />
          </label>
          <button type="button" className={btn} onClick={() => void start()}>
            Start concentrating
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-aux text-danger-soft">
          {error}
        </p>
      )}
    </section>
  );
}
