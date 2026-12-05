'use client';

import { useState } from 'react';
import { ABILITIES, formatModifier } from '@/lib/dnd';
import type { ComputedSheet } from '@/lib/sheet';
import { planCast } from '@/lib/castPlan';
import { castDamageDice, validateRollConfig, withCantripScale } from '@/lib/spells';
import type { SlotState, SpellEntry, useCharacterInventory } from '@/lib/useCharacterInventory';
import { mathText, RollButton, type Roller } from './RollButton';
import { RollConfigEditor } from './RollConfigEditor';
import { ConfirmInline } from '@/components/ui/ConfirmInline';
import { checkBoxClasses } from '@/components/ui/styles';
import { btn, select } from './styles';

type Inventory = ReturnType<typeof useCharacterInventory>;

export function SpellRow({
  entry,
  sheet,
  roller,
  slots,
  inventory,
  concentratingOn = null,
  onConcentrate,
  characterLevel,
}: {
  entry: SpellEntry;
  sheet: ComputedSheet;
  roller: Roller;
  slots: SlotState;
  inventory: Inventory;
  /** Spell the character is concentrating on now, and how to start tracking a new one. */
  concentratingOn?: string | null;
  onConcentrate?: (spell: string) => Promise<{ error: string | null }>;
  /** Total character level, so cantrips grow at 5th, 11th and 17th. */
  characterLevel?: number;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [casting, setCasting] = useState<number | null>(null);
  const [castLevel, setCastLevel] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<'ask' | 'busy' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const { spell, roll_config: stored, id } = entry;
  const cfg = spell ? withCantripScale(stored, spell) : stored;

  const fail = (r: { error: string | null }) => {
    setError(r.error);
    return r.error !== null;
  };

  if (!spell && entry.loading) {
    return (
      <li className="flex flex-col gap-1 py-1">
        <span className="text-aux text-mist">Loading spell...</span>
      </li>
    );
  }

  if (!spell) {
    return (
      <li className="flex flex-col gap-1 py-1">
        <div className="flex items-center gap-3 text-aux">
          <span className="text-mist">Unknown spell ({entry.spell_slug})</span>
          <button type="button" className={btn} onClick={async () => fail(await inventory.removeSpell(id))}>
            Remove
          </button>
        </div>
        {error && <p role="alert" className="text-aux text-danger-soft">{error}</p>}
      </li>
    );
  }

  const eligible = Object.keys(slots)
    .map(Number)
    .filter((l) => l >= spell.level && slots[l].max - slots[l].used > 0)
    .sort((a, b) => a - b);
  const sc = sheet.spellcasting;
  const level = castLevel ?? spell.level;
  const dice = validateRollConfig(cfg) ? null : castDamageDice(cfg, spell.level, level, characterLevel);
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
    const slotLevel = casting;
    setCastLevel(slotLevel);
    setCasting(null);

    // One click does the rest: concentration, the attack and the damage.
    const plan = planCast({
      spell: { name: spell.name, level: spell.level, concentration: spell.concentration },
      cfg,
      slotLevel,
      hasSpellAttack: !!sc,
      saveDc: sc ? sc.saveDc.total : null,
      currentConcentration: concentratingOn,
      spellModifier: sc ? sheet.abilities[sc.ability].modifier : 0,
      characterLevel,
    });
    if (plan.concentration && onConcentrate) {
      const r = await onConcentrate(plan.concentration.spell);
      if (r.error) setError(r.error);
      else if (plan.concentration.replaces) setNote(`Now concentrating on ${spell.name}. ${plan.concentration.replaces} ended.`);
      else setNote(`Concentrating on ${spell.name}.`);
    } else setNote(plan.saveLine);
    for (const step of plan.steps) {
      if (step === 'attack' && sc) await roller.rollD20(`spell.${id}.hit`, `${spell.name} attack`, sc.attack.total);
      if (step === 'damage' && plan.damageDice) await roller.rollDamage(`spell.${id}.damage`, dmgLabel, plan.damageDice, 0);
      if (step === 'heal' && plan.heal) await roller.rollDamage(`spell.${id}.heal`, `${spell.name} ${plan.heal.temp ? 'temporary hit points' : 'healing'}`, plan.heal.dice, 0);
    }
    setBusy(false);
  };

  return (
    <li className="flex flex-col gap-1 py-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-11 text-left text-aux font-semibold hover:underline md:min-h-0">
          {spell.name}
        </button>
        {spell.ritual && <span className="text-aux text-mist">ritual</span>}
        {spell.concentration && <span className="text-aux text-mist">concentration</span>}
        {spell.level >= 1 && (
          <label className="flex min-h-11 items-center gap-2 text-aux text-bone">
            <input type="checkbox" className={checkBoxClasses} checked={entry.prepared} onChange={async (e) => fail(await inventory.setPrepared(id, e.target.checked))} />
            Prepared
          </label>
        )}
        {spell.level >= 1 && (
          <button type="button" className={btn} disabled={eligible.length === 0 || busy} onClick={() => { setCasting(eligible[0]); setError(null); }}>
            Cast
          </button>
        )}
        {castLevel !== null && <span className="text-aux text-success-soft">Cast at level {castLevel}</span>}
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
        {cfg.save && sc && saveName && <span className="text-aux text-bone">DC {sc.saveDc.total} {saveName} save</span>}
        <button type="button" className={btn} onClick={() => setRemoving('ask')} aria-label={`Remove ${spell.name}`}>
          Remove
        </button>
      </div>
      {removing && (
        <ConfirmInline
          message={`Remove ${spell.name} from this sheet? Its roll settings are lost.`}
          confirmLabel="Remove spell"
          pendingLabel="Removing..."
          pending={removing === 'busy'}
          onConfirm={async () => {
            setRemoving('busy');
            const failed = fail(await inventory.removeSpell(id));
            setRemoving(failed ? null : 'busy');
          }}
          onCancel={() => setRemoving(null)}
        />
      )}
      {casting !== null && (
        <div className="flex items-center gap-2 text-aux">
          <label className="flex min-h-11 items-center gap-2 text-aux text-mist">
            Slot level
            <select value={casting} onChange={(e) => setCasting(Number(e.target.value))} className={select}>
              {eligible.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </label>
          <button type="button" className={btn} disabled={busy} onClick={() => void confirmCast()}>Confirm cast</button>
          <button type="button" className={btn} onClick={() => setCasting(null)}>Cancel</button>
        </div>
      )}
      {suggested && !editing && (
        <div className="flex items-center gap-2 text-aux text-bone">
          Suggested from the spell text - check it
          <button type="button" className={btn} onClick={async () => fail(await inventory.setRollConfig(id, { ...cfg, confirmed: true }))}>Confirm</button>
          <button type="button" className={btn} onClick={() => setEditing(true)}>Edit rolls</button>
        </div>
      )}
      {!suggested && !editing && (
        <button type="button" className="min-h-11 self-start text-aux text-mist underline-offset-2 hover:underline md:min-h-0" onClick={() => setEditing(true)}>Edit rolls</button>
      )}
      {editing && (
        <RollConfigEditor config={cfg} onSave={(c) => inventory.setRollConfig(id, c)} onCancel={() => setEditing(false)} />
      )}
      {note && <p role="status" className="text-aux text-mist">{note}</p>}
      {error && <p role="alert" className="text-aux text-danger-soft">{error}</p>}
      {open && (
        <div className="rounded-md bg-ink p-2 text-aux text-bone">
          <p className="text-mist">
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
