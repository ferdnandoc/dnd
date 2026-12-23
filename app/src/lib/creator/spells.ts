import type { Result } from './abilities';
import type { Ruleset } from '../compendium/kinds';
import type { ClassRef } from './build';
import type { RulesetChoice } from './rulesetPref';

/**
 * Starting spells of the character creator (level 1). Pure. The budget comes from the class's
 * progression in the compendium; when the data has no numbers (a custom class, an old record)
 * the budget is zero and the step asks for nothing, the sheet can be filled in by hand later.
 */

export type SpellBudget = { cantrips: number; spells: number; slots: number };

/** What a class gets at level 1, or null for a class without spellcasting. */
export function spellBudget(cls: ClassRef | null): SpellBudget | null {
  const sc = cls?.spellcasting;
  if (!sc) return null;
  const whole = (n: number | undefined) => (typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : 0);
  return { cantrips: whole(sc.cantrips), spells: whole(sc.spells), slots: whole(sc.slots) };
}

/** True when the class casts and the compendium says how many spells it starts with. */
export function needsSpellPicks(cls: ClassRef | null): boolean {
  const b = spellBudget(cls);
  return b !== null && (b.cantrips > 0 || b.spells > 0);
}

/** A spell as the picker needs it. */
export type SpellOption = {
  slug: string;
  name: string;
  level: number;
  classes: string[];
  /** The edition group of the spell; missing when its pack is unknown (then only "All" shows it). */
  ruleset?: Ruleset;
};

/** The spells the edition filter shows. */
export function spellsInRuleset(all: SpellOption[], choice: RulesetChoice): SpellOption[] {
  return choice === 'all' ? all : all.filter((s) => s.ruleset === choice);
}

/** Chosen spells of the class list (`all`) that the edition filter leaves out of `shown`. They stay chosen. */
export function hiddenPicks(chosen: string[], all: SpellOption[], shown: SpellOption[]): SpellOption[] {
  const visible = new Set(shown.map((s) => s.slug));
  return all.filter((s) => chosen.includes(s.slug) && !visible.has(s.slug));
}

/** The class list the spells come from: the record's `spell_list` or the class name. */
export function classSpellList(cls: ClassRef): string {
  return cls.spellcasting?.spell_list?.trim() || cls.name;
}

/** Cantrips and level 1 spells of the class list, sorted by name. */
export function spellsForClass(cls: ClassRef, all: SpellOption[]): { cantrips: SpellOption[]; level1: SpellOption[] } {
  const list = classSpellList(cls).toLowerCase();
  const onList = all.filter((s) => s.classes.some((c) => c.toLowerCase() === list));
  const byName = (a: SpellOption, b: SpellOption) => a.name.localeCompare(b.name, 'en');
  return {
    cantrips: onList.filter((s) => s.level === 0).sort(byName),
    level1: onList.filter((s) => s.level === 1).sort(byName),
  };
}

export function validateSpellPicks(
  picks: { cantrips: string[]; spells: string[] },
  cls: ClassRef,
  all: SpellOption[],
): Result {
  const budget = spellBudget(cls);
  if (!budget) {
    return picks.cantrips.length === 0 && picks.spells.length === 0
      ? { ok: true }
      : { ok: false, error: 'This class does not cast spells.' };
  }
  const available = spellsForClass(cls, all);
  const check = (chosen: string[], want: number, pool: SpellOption[], noun: string): Result => {
    if (new Set(chosen).size !== chosen.length) return { ok: false, error: 'Pick each spell only once.' };
    if (chosen.length !== want) return { ok: false, error: `Choose ${want} ${noun}${want === 1 ? '' : 's'}.` };
    const slugs = new Set(pool.map((s) => s.slug));
    if (chosen.some((s) => !slugs.has(s))) return { ok: false, error: `Pick ${noun}s from the class list.` };
    return { ok: true };
  };
  // Without spells in the compendium for this class the list is empty: nothing can be required.
  if (available.cantrips.length === 0 && available.level1.length === 0) return { ok: true };
  const c = check(picks.cantrips, Math.min(budget.cantrips, available.cantrips.length), available.cantrips, 'cantrip');
  if (!c.ok) return c;
  return check(picks.spells, Math.min(budget.spells, available.level1.length), available.level1, 'spell');
}

/** Rows for the sheet: every starting spell is prepared. Cantrips first. */
export function startingSpellRows(picks: { cantrips: string[]; spells: string[] }): { spell_slug: string; prepared: boolean }[] {
  return [...picks.cantrips, ...picks.spells].map((spell_slug) => ({ spell_slug, prepared: true }));
}

/** Level 1 slot rows (the schema keeps one row per level). Warlock pact slots are shown as level 1 slots. */
export function startingSlotRows(cls: ClassRef): { level: number; max: number }[] {
  const b = spellBudget(cls);
  return b && b.slots > 0 ? [{ level: 1, max: Math.min(9, b.slots) }] : [];
}
