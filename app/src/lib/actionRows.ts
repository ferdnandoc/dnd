// Rows of the single Actions table on the play sheet: sheet attacks, equipped weapons and
// attack or damaging spells. Pure: no React, no Supabase. The roll keys and labels are the same
// ones the Attacks and Spellcasting blocks use, so chat output does not change.

import { actionKindOf, type ActionKind } from '@/lib/actionKind';
import { ABILITIES, formatModifier } from '@/lib/dnd';
import { castDamageDice, validateRollConfig, withCantripScale, type RollConfig } from '@/lib/spells';
import type { Computed, ComputedSheet } from '@/lib/sheet';

/** Attacks and weapons are the Attack action; spells use their casting time. */
export type RowKind = 'attack' | ActionKind;
export type RowFilter = 'all' | 'attack' | 'action' | 'bonus' | 'reaction';

// No "Limited use" chip: the sheet has no per-feature use counts (features are free text).
export const ROW_FILTERS: { key: RowFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'attack', label: 'Attack' },
  { key: 'action', label: 'Action' },
  { key: 'bonus', label: 'Bonus action' },
  { key: 'reaction', label: 'Reaction' },
];

export type HitCell = { key: string; label: string; bonus: number; computed: Computed | null };
export type DamageCell = {
  key: string;
  label: string;
  dice: string;
  bonus: number;
  computed: Computed | null;
  /** Dice plus flat bonus, for the button face: "1d8+3". */
  text: string;
};

export type ActionRow = {
  id: string;
  source: 'attack' | 'weapon' | 'spell';
  name: string;
  kind: RowKind;
  range: string;
  hit: HitCell | null;
  /** Text for spells that use a saving throw instead of an attack: "DC 14 Dexterity". */
  dc: string | null;
  damage: DamageCell | null;
  notes: string;
};

export type WeaponInput = {
  id: string;
  name: string;
  toHit: Computed;
  damageDice: string;
  damageBonus: Computed;
  damageType: string;
  properties?: string[];
};

export type SpellInput = {
  id: string;
  roll_config: RollConfig;
  spell: {
    name: string;
    level: number;
    casting_time: string | null;
    range_text: string | null;
    concentration: boolean;
    ritual: boolean;
    description?: string | null;
    higher_levels?: string | null;
  } | null;
};

function damageCell(key: string, label: string, dice: string, computed: Computed | null): DamageCell {
  const bonus = computed?.total ?? 0;
  return { key, label, dice, bonus, computed, text: dice + (bonus === 0 ? '' : formatModifier(bonus)) };
}

function join(parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(', ');
}

/** "Ammunition (range 80/320)" and "Thrown (range 20/60)" give a range; Reach is 10 ft; otherwise 5 ft. */
export function weaponRange(properties: string[] | undefined): string {
  const props = properties ?? [];
  for (const p of props) {
    const m = /range\s+(\d+(?:\s*\/\s*\d+)?)/i.exec(p);
    if (m) return `${m[1].replace(/\s+/g, '')} ft`;
  }
  return props.some((p) => p.toLowerCase() === 'reach') ? '10 ft' : '5 ft';
}

export function buildActionRows(input: {
  attacks: ComputedSheet['attacks'];
  weapons: WeaponInput[];
  spells: SpellInput[];
  spellcasting: ComputedSheet['spellcasting'];
  /** Total character level, so cantrips show the dice they roll at 5th, 11th and 17th. */
  characterLevel?: number;
}): ActionRow[] {
  const rows: ActionRow[] = [];

  input.attacks.forEach(({ attack, toHit, damageBonus }, i) => {
    const label = attack.damage_type ? `${attack.name} damage (${attack.damage_type})` : `${attack.name} damage`;
    rows.push({
      id: `attack.${i}`,
      source: 'attack',
      name: attack.name,
      kind: 'attack',
      range: '-',
      hit: { key: `attack.${i}.hit`, label: `${attack.name} attack`, bonus: toHit.total, computed: toHit },
      dc: null,
      damage:
        attack.damage_dice === ''
          ? null
          : damageCell(`attack.${i}.damage`, label, attack.damage_dice, damageBonus),
      notes: attack.damage_type,
    });
  });

  for (const w of input.weapons) {
    const label = w.damageType ? `${w.name} damage (${w.damageType})` : `${w.name} damage`;
    rows.push({
      id: `weapon.${w.id}`,
      source: 'weapon',
      name: w.name,
      kind: 'attack',
      range: weaponRange(w.properties),
      hit: { key: `weapon.${w.id}.hit`, label: `${w.name} attack`, bonus: w.toHit.total, computed: w.toHit },
      dc: null,
      damage: w.damageDice === '' ? null : damageCell(`weapon.${w.id}.damage`, label, w.damageDice, w.damageBonus),
      notes: join([w.damageType, ...(w.properties ?? [])]),
    });
  }

  const sc = input.spellcasting;
  for (const e of input.spells) {
    const spell = e.spell;
    if (!spell) continue;
    const cfg = withCantripScale(e.roll_config, { level: spell.level, description: spell.description ?? null, higher_levels: spell.higher_levels ?? null });
    const dice = validateRollConfig(cfg) ? null : castDamageDice(cfg, spell.level, spell.level, input.characterLevel);
    const hasAttack = !!cfg.attack && !!sc;
    if (!hasAttack && !dice) continue;
    const saveName = cfg.save ? ABILITIES.find((a) => a.key === cfg.save)?.label : null;
    const label = `${spell.name} damage${cfg.damage_type ? ` (${cfg.damage_type})` : ''}`;
    rows.push({
      id: `spell.${e.id}`,
      source: 'spell',
      name: spell.name,
      kind: actionKindOf(spell.casting_time),
      range: spell.range_text ?? '-',
      hit:
        hasAttack && sc
          ? { key: `spell.${e.id}.hit`, label: `${spell.name} attack`, bonus: sc.attack.total, computed: sc.attack }
          : null,
      dc: cfg.save && sc && saveName ? `DC ${sc.saveDc.total} ${saveName}` : null,
      damage: dice ? damageCell(`spell.${e.id}.damage`, label, dice, null) : null,
      notes: join([
        spell.level === 0 ? 'Cantrip' : `Level ${spell.level}`,
        cfg.damage_type,
        spell.concentration && 'concentration',
        spell.ritual && 'ritual',
      ]),
    });
  }
  return rows;
}

export function filterActionRows(rows: ActionRow[], filter: RowFilter): ActionRow[] {
  return filter === 'all' ? rows : rows.filter((r) => r.kind === filter);
}
