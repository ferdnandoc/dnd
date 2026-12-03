'use client';

import { useMemo, useState } from 'react';
import { cryptoRng } from '@/lib/combat';
import { longRest, parseHitDice, parseResources, shortRestResources, spendHitDie, totalHitDice, type Resource } from '@/lib/rest';
import type { CharacterRow } from '@/lib/types';
import type { CharacterPatch } from '@/lib/useCharacter';
import type { SlotState } from '@/lib/useCharacterInventory';
import { btn } from './styles';

type Result = { error: string | null };

/** Hit dice, short and long rest, and class resources (Rage, Ki, Channel Divinity...). */
export function RestBlock({
  character,
  conMod,
  slots,
  restoreSlots,
  save,
}: {
  character: CharacterRow;
  conMod: number;
  slots: SlotState;
  restoreSlots: () => Promise<Result>;
  save: (patch: CharacterPatch) => Promise<Result>;
}) {
  const terms = useMemo(() => parseHitDice(character.hit_dice), [character.hit_dice]);
  const total = terms ? totalHitDice(terms) : 0;
  const used = Math.min(character.hit_dice_used ?? 0, total);
  const left = total - used;
  const resources = useMemo(() => parseResources(character.resources), [character.resources]);
  const [message, setMessage] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newMax, setNewMax] = useState('1');
  const [newRecharge, setNewRecharge] = useState<'short' | 'long'>('long');

  const hp = { current: character.hit_points_current, max: character.hit_points_max, temp: character.hit_points_temp };

  const report = (r: Result, ok: string) => setMessage(r.error ?? ok);

  const spend = async () => {
    if (!terms || left < 1) return;
    // Spend from the largest die first: it heals the most.
    const die = Math.max(...terms.map((t) => t.die));
    const r = spendHitDie(hp, die, conMod, cryptoRng);
    if (!r) return;
    const res = await save({ hit_points_current: r.hp.current, hit_dice_used: used + 1 });
    report(res, `Rolled d${die}: ${r.rolled}${conMod >= 0 ? ' + ' : ' - '}${Math.abs(conMod)}. Healed ${r.healed} HP.`);
  };

  const shortRest = async () => {
    const res = await save({ resources: shortRestResources(resources) });
    report(res, 'Short rest taken. Spend hit dice to heal.');
  };

  const doLongRest = async () => {
    const out = longRest({
      hp,
      hitDiceTotal: total,
      hitDiceUsed: used,
      slots: Object.fromEntries(Object.entries(slots).map(([l, s]) => [Number(l), { max: s.max, used: s.used }])),
      resources,
    });
    const res = await save({
      hit_points_current: out.hp.current,
      hit_points_temp: out.hp.temp,
      hit_dice_used: out.hitDiceUsed,
      resources: out.resources,
      death_save_successes: 0,
      death_save_failures: 0,
    });
    if (res.error) return setMessage(res.error);
    const slotRes = await restoreSlots();
    report(slotRes, 'Long rest taken. HP, spell slots, resources and half your hit dice are back.');
  };

  const setResources = (next: Resource[]) => save({ resources: next });
  const addResource = async () => {
    const max = Number(newMax);
    const next = parseResources([...resources, { name: newName, max, used: 0, recharge: newRecharge }]);
    if (next.length === resources.length) return setMessage('Give the resource a name and a size from 1 to 99.');
    const res = await setResources(next);
    if (!res.error) setNewName('');
    report(res, 'Resource added.');
  };

  return (
    <section aria-label="Rests and resources" className="rounded-md border border-line p-3">
      <h3 className="mb-2 text-aux font-semibold text-mist">Rest and resources</h3>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-aux" data-testid="hit-dice-left">
          Hit dice: {terms ? `${left} / ${total}` : 'set them in the Hit Dice field'}
        </span>
        <button type="button" className={btn} disabled={!terms || left < 1} onClick={() => void spend()}>
          Spend a hit die
        </button>
        <button type="button" className={btn} onClick={() => void shortRest()}>
          Short rest
        </button>
        <button type="button" className={btn} onClick={() => void doLongRest()}>
          Long rest
        </button>
      </div>
      {message && (
        <p role="status" className="mt-2 text-aux text-mist">
          {message}
        </p>
      )}
      <ul className="mt-3 flex flex-col gap-1">
        {resources.map((r, i) => (
          <li key={`${r.name}-${i}`} className="flex flex-wrap items-center gap-2 text-aux">
            <span className="w-40 truncate">{r.name}</span>
            <span aria-label={`${r.name}: ${r.max - r.used} of ${r.max} left`}>
              {r.max - r.used} / {r.max}
            </span>
            <span className="text-mist">{r.recharge === 'short' ? 'short rest' : 'long rest'}</span>
            <button type="button" className={btn} disabled={r.used >= r.max} onClick={() => void setResources(resources.map((x, j) => (j === i ? { ...x, used: x.used + 1 } : x)))}>
              Use
            </button>
            <button type="button" className={btn} onClick={() => void setResources(resources.filter((_, j) => j !== i))} aria-label={`Remove ${r.name}`}>
              Remove
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-end gap-2 text-aux">
        <label className="flex flex-col">
          Resource
          <input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={60} className="rounded-md border border-line bg-slate px-2 py-1" placeholder="Rage" />
        </label>
        <label className="flex flex-col">
          Uses
          <input value={newMax} onChange={(e) => setNewMax(e.target.value)} inputMode="numeric" className="w-16 rounded-md border border-line bg-slate px-2 py-1" />
        </label>
        <label className="flex flex-col">
          Comes back on
          <select value={newRecharge} onChange={(e) => setNewRecharge(e.target.value === 'short' ? 'short' : 'long')} className="rounded-md border border-line bg-slate px-2 py-1">
            <option value="long">Long rest</option>
            <option value="short">Short rest</option>
          </select>
        </label>
        <button type="button" className={btn} onClick={() => void addResource()}>
          Add resource
        </button>
      </div>
    </section>
  );
}
