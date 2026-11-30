'use client';

import { useState } from 'react';
import { ABILITIES, formatModifier } from '@/lib/dnd';
import type { ComputedSheet } from '@/lib/sheet';
import { castDamageDice, validateRollConfig } from '@/lib/spells';
import type { SlotState, SpellEntry, useCharacterInventory } from '@/lib/useCharacterInventory';
import { mathText, RollButton, type Roller } from './RollButton';
import { RollConfigEditor } from './RollConfigEditor';

type Inventory = ReturnType<typeof useCharacterInventory>;
const btn = 'rounded-md border border-zinc-700 px-2 py-0.5 text-xs hover:bg-zinc-800 disabled:opacity-50';

export function SpellRow({
  entry,
  sheet,
  roller,
  slots,
  inventory,
}: {
  entry: SpellEntry;
  sheet: ComputedSheet;
  roller: Roller;
  slots: SlotState;
  inventory: Inventory;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [casting, setCasting] = useState<number | null>(null);
  const [castLevel, setCastLevel] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { spell, roll_config: cfg, id } = entry;

  const fail = (r: { error: string | null }) => {
    setError(r.error);
    return r.error !== null;
  };

  if (!spell && entry.loading) {
    return (
      <li className="flex flex-col gap-1 py-1">
        <span className="text-sm text-zinc-400">Loading spell...</span>
      </li>
    );
  }

  if (!spell) {
    return (
      <li className="flex flex-col gap-1 py-1">
        <div className="flex items-center gap-3 text-sm">
          <span className="text-zinc-400">Unknown spell ({entry.spell_slug})</span>
          <button type="button" className={btn} onClick={async () => fail(await inventory.removeSpell(id))}>
            Remove
          </button>
        </div>
        {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
      </li>
    );
  }

  const eligible = Object.keys(slots)
    .map(Number)
    .filter((l) => l >= spell.level && slots[l].max - slots[l].used > 0)
    .sort((a, b) => a - b);
  const sc = sheet.spellcasting;
  const level = castLevel ?? spell.level;
  const dice = validateRollConfig(cfg) ? null : castDamageDice(cfg, spell.level, level);
  const dmgLabel = `${spell.name} damage${cfg.damage_type ? ` (${cfg.damage_type})` : ''}`;
  const suggested = cfg.confirmed !== true && Object.keys(cfg).some((k) => k !== 'confirmed');
  const saveName = cfg.save ? ABILITIES.find((a) => a.key === cfg.save)?.label : null;

  const confirmCast = async () => {
    if (casting === null) return;
    setBusy(true);
    const spent = await inventory.spendSlot(casting);
    if (fail(spent)) return setBusy(false);
    const posted = await inventory.announceCast(spell.name, casting);
    setError(posted.error ? 'Slot spent, but the message could not be posted.' : null);
    setCastLevel(casting);
    setCasting(null);
    setBusy(false);
  };

  return (
    <li className="flex flex-col gap-1 py-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="text-left text-sm font-medium hover:underline">
          {spell.name}
        </button>
        {spell.ritual && <span className="text-xs text-zinc-400">ritual</span>}
        {spell.concentration && <span className="text-xs text-zinc-400">concentration</span>}
        {spell.level >= 1 && (
          <label className="flex items-center gap-1 text-xs text-zinc-400">
            <input type="checkbox" checked={entry.prepared} onChange={async (e) => fail(await inventory.setPrepared(id, e.target.checked))} />
            Prepared
          </label>
        )}
        {spell.level >= 1 && (
          <button type="button" className={btn} disabled={eligible.length === 0 || busy} onClick={() => { setCasting(eligible[0]); setError(null); }}>
            Cast
          </button>
        )}
        {castLevel !== null && <span className="text-xs text-emerald-400">Cast at level {castLevel}</span>}
        {cfg.attack && sc && (
          <RollButton
            label="Attack"
            value={formatModifier(sc.attack.total)}
            ariaLabel={`${spell.name} attack ${formatModifier(sc.attack.total)}`}
            title={mathText(sc.attack)}
            outcome={roller.last}
            myKey={`spell.${id}.hit`}
            disabled={roller.pending}
            onRoll={(e) => void roller.rollD20(`spell.${id}.hit`, `${spell.name} attack`, sc.attack.total, e)}
          />
        )}
        {dice && (
          <RollButton
            label="Damage"
            value={dice}
            ariaLabel={`${dmgLabel} ${dice}`}
            outcome={roller.last}
            myKey={`spell.${id}.damage`}
            disabled={roller.pending}
            onRoll={() => void roller.rollDamage(`spell.${id}.damage`, dmgLabel, dice, 0)}
          />
        )}
        {cfg.save && sc && saveName && <span className="text-sm text-zinc-300">DC {sc.saveDc.total} {saveName} save</span>}
        <button type="button" className={btn} onClick={async () => fail(await inventory.removeSpell(id))}>
          Remove
        </button>
      </div>
      {casting !== null && (
        <div className="flex items-center gap-2 text-sm">
          <label className="flex items-center gap-1 text-xs text-zinc-400">
            Slot level
            <select value={casting} onChange={(e) => setCasting(Number(e.target.value))} className="rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5 text-sm">
              {eligible.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </label>
          <button type="button" className={btn} disabled={busy} onClick={() => void confirmCast()}>Confirm cast</button>
          <button type="button" className={btn} onClick={() => setCasting(null)}>Cancel</button>
        </div>
      )}
      {suggested && !editing && (
        <div className="flex items-center gap-2 text-xs text-amber-400">
          Suggested from the spell text - check it
          <button type="button" className={btn} onClick={async () => fail(await inventory.setRollConfig(id, { ...cfg, confirmed: true }))}>Confirm</button>
          <button type="button" className={btn} onClick={() => setEditing(true)}>Edit rolls</button>
        </div>
      )}
      {!suggested && !editing && (
        <button type="button" className="self-start text-xs text-zinc-400 hover:underline" onClick={() => setEditing(true)}>Edit rolls</button>
      )}
      {editing && (
        <RollConfigEditor config={cfg} onSave={(c) => inventory.setRollConfig(id, c)} onCancel={() => setEditing(false)} />
      )}
      {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
      {open && (
        <div className="rounded-md bg-zinc-900 p-2 text-xs text-zinc-300">
          <p className="text-zinc-400">
            {[spell.school, spell.casting_time, spell.range_text, [spell.verbal && 'V', spell.somatic && 'S', spell.material && 'M'].filter(Boolean).join(', '), spell.duration, spell.classes.join(', ')]
              .filter(Boolean)
              .join(' | ')}
          </p>
          <p className="mt-1 whitespace-pre-wrap">{spell.description}</p>
          {spell.higher_levels && <p className="mt-1 whitespace-pre-wrap">{spell.higher_levels}</p>}
        </div>
      )}
    </li>
  );
}
