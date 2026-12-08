'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { CombatantView } from '@/lib/encounterActions';
import type { useEncounter } from '@/lib/useEncounter';
import { useSheetRoller } from '@/lib/useSheetRoller';
import { computeSheet, type SheetInput } from '@/lib/sheet';
import { formatModifier } from '@/lib/dnd';
import { castHealing, type RollConfig } from '@/lib/spells';
import { healSummary, suggestHealing, type HealEffect, type HealKind } from '@/lib/healing';
import { useCharacterInventory, type SpellEntry } from '@/lib/useCharacterInventory';
import { Button } from '@/components/ui/Button';
import { orderTargets } from '@/lib/targetOrder';

type Encounter = ReturnType<typeof useEncounter>;
type Roller = ReturnType<typeof useSheetRoller>;

const selectClass = 'min-h-11 rounded-md border border-line-strong bg-ink px-2 text-bone';
const rollBtn =
  'inline-flex min-h-11 items-center rounded-md border border-line-strong bg-slate px-3 py-1 text-left text-aux hover:bg-slate-hover disabled:opacity-50';

/** The heal part of a saved roll config, or what the spell text suggests while nothing was confirmed. */
export function healConfigFor(cfg: RollConfig, spell: { description: string | null; higher_levels: string | null }): RollConfig {
  if (cfg.heal_dice) return cfg;
  return cfg.confirmed === true ? cfg : { ...cfg, ...suggestHealing(spell) };
}

/**
 * Rolls the healing on the server (chat roll) and keeps the total once it comes back.
 * `last` goes away after a few seconds, the total stays here until the card is reset.
 */
function useHealRoll(roller: Roller, key: string) {
  const [total, setTotal] = useState<number | null>(null);
  const waiting = useRef(false);
  useEffect(() => {
    const last = roller.last;
    if (waiting.current && last && last.key === key && 'roll' in last) {
      waiting.current = false;
      setTotal(Math.max(0, last.roll.total));
    }
  }, [roller.last, key]);
  return {
    total,
    reset: () => setTotal(null),
    roll: async (label: string, dice: string) => {
      waiting.current = true;
      await roller.rollDamage(key, label, dice, 0);
    },
  };
}

/**
 * Choose the targets, then apply the rolled amount. The GM applies to anyone (a monster needs the
 * explicit confirmation of this button); a player applies only to their own character, for the other
 * creatures the roll is in the chat and the GM applies it from the combatant panel.
 */
function ApplyHeal({
  encounter,
  isDm,
  amount,
  kind,
  title,
  targets,
  onDone,
}: {
  encounter: Encounter;
  isDm: boolean;
  amount: number;
  kind: HealKind;
  title: string;
  targets: CombatantView[];
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [revive, setRevive] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const mine = targets.filter((t) => isDm || t.isOwn);
  const others = targets.filter((t) => !mine.includes(t));

  async function apply() {
    setBusy(true);
    setError(null);
    const done: string[] = [];
    for (const t of mine) {
      const r = await encounter.healCombatant(t.id, amount, { temp: kind === 'temp', revive: isDm && revive });
      if (r.error) {
        setError(`${r.error} ${done.length} of ${mine.length} applied.`);
        break;
      }
      done.push(
        r.reason === 'dead'
          ? `${t.label} is dead: ordinary healing does not revive.`
          : kind === 'temp'
            ? `${t.label}: ${r.tempGained > 0 ? `+${r.tempGained} temporary hit points` : 'already has as many or more temporary hit points'}.`
            : `${t.label}: ${r.healed > 0 ? `+${r.healed} hit points` : 'no hit points to heal'}.`,
      );
    }
    setLines(done);
    setBusy(false);
    if (done.length === mine.length) onDone();
  }

  return (
    <div className="w-full space-y-1" data-testid="heal-apply">
      <p className="text-bone">
        {title}: <span className="num font-semibold">{amount}</span> {kind === 'temp' ? 'temporary hit points' : 'hit points'}
      </p>
      {mine.map((t) => (
        <p key={t.id} className="text-mist">
          {healSummary(t.label, amount, kind)}
          {t.monsterSlug && ' (confirm to apply)'}.
        </p>
      ))}
      {others.length > 0 && (
        <p className="text-mist">The roll is in the chat. Ask the GM to apply it to {others.map((t) => t.label).join(', ')}.</p>
      )}
      {isDm && kind === 'hp' && (
        <label className="flex min-h-11 items-center gap-2 text-mist">
          <input type="checkbox" checked={revive} onChange={(e) => setRevive(e.target.checked)} />
          Allow reviving a dead target
        </label>
      )}
      {mine.length > 0 && (
        <Button disabled={busy} onClick={() => void apply()}>
          {isDm && mine.some((t) => t.monsterSlug) ? 'Confirm and apply' : 'Apply'}
        </Button>
      )}
      {lines.map((l) => (
        <p key={l} className="text-success-soft">{l}</p>
      ))}
      {error && (
        <p role="alert" className="text-danger-soft">
          {error}
        </p>
      )}
    </div>
  );
}

function TargetChecks({
  options,
  picked,
  setPicked,
  max,
  name,
}: {
  options: CombatantView[];
  picked: string[];
  setPicked: (ids: string[]) => void;
  max: number;
  name: string;
}) {
  return (
    <fieldset className="w-full">
      <legend className="text-aux text-mist">
        {max > 1 ? `Targets for ${name} (up to ${max})` : `Target for ${name}`}
      </legend>
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {options.map((o) => (
          <li key={o.id}>
            <label className="flex min-h-11 items-center gap-1 text-bone">
              <input
                type={max > 1 ? 'checkbox' : 'radio'}
                name={`heal-target-${name}`}
                checked={picked.includes(o.id)}
                onChange={(e) => {
                  if (max === 1) return setPicked([o.id]);
                  if (!e.target.checked) return setPicked(picked.filter((id) => id !== o.id));
                  if (picked.length < max) setPicked([...picked, o.id]);
                }}
              />
              {o.label}
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

/** A healing spell of the character: slot, targets, roll, apply. Players only (the GM uses the panel of the combatant). */
export function HealSpellRow({
  entry,
  encounter,
  c,
  inventory,
  sheet,
  cfg,
}: {
  entry: SpellEntry;
  encounter: Encounter;
  c: CombatantView;
  inventory: ReturnType<typeof useCharacterInventory>;
  sheet: ReturnType<typeof computeSheet>;
  cfg: RollConfig;
}) {
  const { spell } = entry;
  const character = encounter.characters[c.characterId ?? ''];
  const roller = useSheetRoller(character?.campaign_id ?? '', character?.name ?? c.label);
  const key = `heal.spell.${entry.id}`;
  const heal = useHealRoll(roller, key);
  const eligible = useMemo(
    () =>
      spell
        ? Object.keys(inventory.slots).map(Number).filter((l) => l >= spell.level && l >= 1 && inventory.slots[l].max - inventory.slots[l].used > 0).sort((a, b) => a - b)
        : [],
    [inventory.slots, spell],
  );
  const [slot, setSlot] = useState<number | null>(null);
  const [picked, setPicked] = useState<string[]>([c.id]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sc = sheet.spellcasting;
  if (!spell || !sc) return null;

  const level = spell.level === 0 ? 0 : slot ?? eligible[0] ?? null;
  const modifier = sheet.abilities[sc.ability].modifier;
  const dice = level === null ? null : castHealing(cfg, spell.level, level, modifier);
  const temp = cfg.heal_temp === true;
  const max = cfg.heal_targets ?? 1;
  // Players see their party: other characters can be named as targets, only the owner can apply.
  const options = orderTargets(c, encounter.combatants.filter((o) => o.isPc));
  const chosen = options.filter((o) => picked.includes(o.id));
  const noun = temp ? 'temporary hit points' : 'healing';

  async function cast() {
    if (!dice || level === null || !spell) return;
    setBusy(true);
    setError(null);
    if (spell.level >= 1) {
      const spent = await inventory.spendSlot(level);
      if (spent.error) {
        setError(spent.error);
        setBusy(false);
        return;
      }
    }
    await heal.roll(`${spell.name} ${noun}`, dice);
    setBusy(false);
  }

  return (
    <li className="flex flex-wrap items-center gap-2" data-testid="heal-spell-row">
      <span className="w-32 text-aux text-bone">
        {spell.name}
        <span className="block text-mist">{temp ? 'Temporary hit points' : 'Healing'} {dice ?? ''}</span>
      </span>
      {spell.level >= 1 && (
        <label className="flex items-center gap-1 text-aux text-mist">
          Slot
          <select aria-label={`Slot level for ${spell.name}`} className={selectClass} value={level ?? ''} onChange={(e) => setSlot(Number(e.target.value))}>
            {eligible.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>
      )}
      {cfg.heal_add_modifier && <span className="text-aux text-mist">Casting modifier {formatModifier(modifier)} included</span>}
      <TargetChecks options={options} picked={picked} setPicked={setPicked} max={max} name={spell.name} />
      <button type="button" className={rollBtn} disabled={busy || roller.pending || !dice || heal.total !== null || chosen.length === 0} onClick={() => void cast()}>
        Cast {spell.name} ({dice ?? 'no slot'})
      </button>
      {heal.total !== null && (
        <ApplyHeal
          encounter={encounter}
          isDm={false}
          amount={heal.total}
          kind={temp ? 'temp' : 'hp'}
          title={spell.name}
          targets={chosen}
          onDone={heal.reset}
        />
      )}
      {heal.total !== null && (
        <button type="button" className={rollBtn} onClick={heal.reset}>
          Discard
        </button>
      )}
      {error && (
        <p role="alert" className="w-full text-aux text-danger-soft">
          {error}
        </p>
      )}
    </li>
  );
}

/** Healing spells (and only those) among the spells of the character. */
export function healEntries(entries: SpellEntry[], hasSpellcasting: boolean): { entry: SpellEntry; cfg: RollConfig }[] {
  if (!hasSpellcasting) return [];
  return entries.flatMap((entry) => {
    if (!entry.spell || (entry.spell.level > 0 && !entry.prepared)) return [];
    const cfg = healConfigFor(entry.roll_config, entry.spell);
    return cfg.heal_dice ? [{ entry, cfg }] : [];
  });
}

export type MonsterHealContext = {
  self: CombatantView;
  options: CombatantView[];
  encounter: Encounter;
};

/** Button and confirmation for an action of a monster that heals or gives temporary hit points. GM only. */
export function MonsterHealAction({
  action,
  effect,
  roller,
  context,
  rollKey,
}: {
  action: string;
  effect: HealEffect;
  roller: Roller;
  context: MonsterHealContext;
  rollKey: string;
}) {
  const heal = useHealRoll(roller, rollKey);
  const options = effect.selfOnly ? [context.self] : orderTargets(context.self, context.options);
  const [picked, setPicked] = useState<string[]>([context.self.id]);
  const chosen = options.filter((o) => picked.includes(o.id));
  const noun = effect.kind === 'temp' ? 'temporary hit points' : 'healing';

  return (
    <div className="space-y-1" data-testid="monster-heal">
      {effect.conditional && <p className="text-mist">The text puts a condition on this. Check it before you apply.</p>}
      {!effect.selfOnly && <TargetChecks options={options} picked={picked} setPicked={setPicked} max={1} name={action} />}
      <button type="button" className={rollBtn} disabled={roller.pending || heal.total !== null || chosen.length === 0} onClick={() => void heal.roll(`${action} ${noun}`, effect.dice)}>
        Roll {noun} {effect.dice}
      </button>
      {heal.total !== null && (
        <>
          <ApplyHeal
            encounter={context.encounter}
            isDm
            amount={heal.total}
            kind={effect.kind}
            title={action}
            targets={chosen}
            onDone={heal.reset}
          />
          <button type="button" className={rollBtn} onClick={heal.reset}>
            Discard
          </button>
        </>
      )}
    </div>
  );
}
