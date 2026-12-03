'use client';

import { useState } from 'react';
import { cryptoRng } from '@/lib/combat';
import { addHitDie, canLevelUp, hpGain, type HpMode } from '@/lib/levelUp';
import { parseHitDice } from '@/lib/rest';
import type { CharacterRow } from '@/lib/types';
import type { CharacterPatch } from '@/lib/useCharacter';
import { btn } from './styles';

const DICE = [6, 8, 10, 12];

export function LevelUpBlock({
  character,
  conMod,
  save,
}: {
  character: CharacterRow;
  conMod: number;
  save: (patch: CharacterPatch) => Promise<{ error: string | null }>;
}) {
  const known = parseHitDice(character.hit_dice);
  const [die, setDie] = useState(known ? Math.max(...known.map((t) => t.die)) : 8);
  const [mode, setMode] = useState<HpMode>('average');
  const [message, setMessage] = useState<string | null>(null);

  if (!canLevelUp(character.level)) return null;

  const levelUp = async () => {
    const gain = hpGain(die, conMod, mode, cryptoRng);
    const res = await save({
      level: character.level + 1,
      hit_points_max: character.hit_points_max + gain,
      hit_points_current: character.hit_points_current + gain,
      hit_dice: addHitDie(character.hit_dice, die),
    });
    setMessage(res.error ?? `Level ${character.level + 1}. Max HP +${gain}. Update spell slots and features by hand.`);
  };

  return (
    <section aria-label="Level up" className="rounded-md border border-line p-3">
      <h3 className="mb-2 text-aux font-semibold text-mist">Level up</h3>
      <div className="flex flex-wrap items-end gap-2 text-aux">
        <label className="flex flex-col">
          Class hit die
          <select value={die} onChange={(e) => setDie(Number(e.target.value))} className="rounded-md border border-line bg-slate px-2 py-1">
            {DICE.map((d) => (
              <option key={d} value={d}>
                d{d}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col">
          Hit points
          <select value={mode} onChange={(e) => setMode(e.target.value === 'roll' ? 'roll' : 'average')} className="rounded-md border border-line bg-slate px-2 py-1">
            <option value="average">Take the average</option>
            <option value="roll">Roll</option>
          </select>
        </label>
        <button type="button" className={btn} onClick={() => void levelUp()}>
          Level up to {character.level + 1}
        </button>
      </div>
      {message && (
        <p role="status" className="mt-2 text-aux text-mist">
          {message}
        </p>
      )}
    </section>
  );
}
