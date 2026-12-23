import { describe, expect, it } from 'vitest';
import type { ClassRef } from './build';
import {
  classSpellList,
  hiddenPicks,
  needsSpellPicks,
  spellBudget,
  spellsForClass,
  spellsInRuleset,
  startingSlotRows,
  startingSpellRows,
  validateSpellPicks,
  type SpellOption,
} from './spells';

const wizard: ClassRef = {
  slug: 'wizard',
  name: 'Wizard',
  hit_die: 6,
  saving_throw_proficiencies: ['int', 'wis'],
  skill_choices: { count: 2, from: ['arcana'] },
  starting_equipment: [],
  spellcasting: { ability: 'int', spell_list: 'Wizard', cantrips: 3, spells: 4, slots: 2 },
};
const fighter: ClassRef = { ...wizard, slug: 'fighter', name: 'Fighter', spellcasting: null };

const spell = (slug: string, level: number, classes: string[]): SpellOption => ({ slug, name: slug.replace('-', ' '), level, classes });
const all: SpellOption[] = [
  spell('fire-bolt', 0, ['Wizard', 'Sorcerer']),
  spell('light', 0, ['Wizard', 'Cleric']),
  spell('mage-hand', 0, ['Wizard']),
  spell('prestidigitation', 0, ['Wizard']),
  spell('shield', 1, ['wizard']),
  spell('magic-missile', 1, ['Wizard']),
  spell('sleep', 1, ['Wizard']),
  spell('detect-magic', 1, ['Wizard']),
  spell('burning-hands', 1, ['Wizard']),
  spell('bless', 1, ['Cleric']),
  spell('fireball', 3, ['Wizard']),
];

describe('spellBudget', () => {
  it('is null for a class that does not cast', () => {
    expect(spellBudget(fighter)).toBeNull();
    expect(spellBudget(null)).toBeNull();
    expect(needsSpellPicks(fighter)).toBe(false);
  });
  it('reads the level 1 numbers and ignores bad values', () => {
    expect(spellBudget(wizard)).toEqual({ cantrips: 3, spells: 4, slots: 2 });
    const odd = { ...wizard, spellcasting: { ability: 'int' as const, cantrips: -1, spells: 1.5 } };
    expect(spellBudget(odd)).toEqual({ cantrips: 0, spells: 0, slots: 0 });
    expect(needsSpellPicks(odd)).toBe(false);
  });
});

describe('spellsForClass', () => {
  it('keeps cantrips and level 1 spells of the class list, matching the class name without case', () => {
    const r = spellsForClass(wizard, all);
    expect(r.cantrips.map((s) => s.slug)).toEqual(['fire-bolt', 'light', 'mage-hand', 'prestidigitation']);
    expect(r.level1.map((s) => s.slug)).toContain('shield');
    expect(r.level1.map((s) => s.slug)).not.toContain('bless');
    expect(r.level1.map((s) => s.slug)).not.toContain('fireball');
  });
  it('uses the class name when the record has no spell list', () => {
    const c = { ...wizard, spellcasting: { ability: 'int' as const } };
    expect(classSpellList(c)).toBe('Wizard');
  });
});

describe('edition filter', () => {
  const old: SpellOption = { ...spell('fire-bolt-2014', 0, ['Wizard']), ruleset: '5e' };
  const current: SpellOption = { ...spell('fire-bolt', 0, ['Wizard']), ruleset: '5.5e' };
  const srd: SpellOption = { ...spell('light', 0, ['Wizard']), ruleset: 'srd' };
  const untagged = spell('odd', 0, ['Wizard']);
  const mixed = [old, current, srd, untagged];

  it('keeps only the spells of the chosen edition', () => {
    expect(spellsInRuleset(mixed, '5e')).toEqual([old]);
    expect(spellsInRuleset(mixed, '5.5e')).toEqual([current]);
    expect(spellsInRuleset(mixed, 'srd')).toEqual([srd]);
  });
  it('keeps every spell when the choice is All', () => {
    expect(spellsInRuleset(mixed, 'all')).toEqual(mixed);
  });
  it('names the picks the filter leaves out, so they can still be seen and removed', () => {
    const chosen = ['fire-bolt-2014', 'fire-bolt'];
    expect(hiddenPicks(chosen, mixed, spellsInRuleset(mixed, '5.5e'))).toEqual([old]);
    expect(hiddenPicks(chosen, mixed, mixed)).toEqual([]);
  });
});

describe('validateSpellPicks', () => {
  const good = { cantrips: ['fire-bolt', 'light', 'mage-hand'], spells: ['shield', 'sleep', 'magic-missile', 'detect-magic'] };
  it('accepts the exact budget from the class list', () => {
    expect(validateSpellPicks(good, wizard, all)).toEqual({ ok: true });
  });
  it('asks for the right count', () => {
    expect(validateSpellPicks({ ...good, cantrips: ['fire-bolt'] }, wizard, all)).toEqual({ ok: false, error: 'Choose 3 cantrips.' });
    expect(validateSpellPicks({ ...good, spells: good.spells.slice(0, 3) }, wizard, all)).toEqual({ ok: false, error: 'Choose 4 spells.' });
  });
  it('refuses repeats and spells off the class list', () => {
    expect(validateSpellPicks({ ...good, cantrips: ['light', 'light', 'mage-hand'] }, wizard, all).ok).toBe(false);
    expect(validateSpellPicks({ ...good, spells: ['bless', 'sleep', 'magic-missile', 'detect-magic'] }, wizard, all).ok).toBe(false);
    expect(validateSpellPicks({ ...good, spells: ['fireball', 'sleep', 'magic-missile', 'detect-magic'] }, wizard, all).ok).toBe(false);
  });
  it('refuses spells for a class that does not cast', () => {
    expect(validateSpellPicks({ cantrips: [], spells: [] }, fighter, all)).toEqual({ ok: true });
    expect(validateSpellPicks({ cantrips: ['light'], spells: [] }, fighter, all).ok).toBe(false);
  });
  it('asks for nothing when the compendium has no spells for the class', () => {
    expect(validateSpellPicks({ cantrips: [], spells: [] }, wizard, [])).toEqual({ ok: true });
  });
  it('never asks for more spells than the list has', () => {
    const few = all.filter((s) => s.slug !== 'burning-hands' && s.slug !== 'detect-magic' && s.slug !== 'sleep');
    expect(validateSpellPicks({ ...good, spells: ['shield', 'magic-missile'] }, wizard, few)).toEqual({ ok: true });
  });
});

describe('rows for the sheet', () => {
  it('prepares every starting spell and lists cantrips first', () => {
    expect(startingSpellRows({ cantrips: ['light'], spells: ['shield'] })).toEqual([
      { spell_slug: 'light', prepared: true },
      { spell_slug: 'shield', prepared: true },
    ]);
  });
  it('gives one row of level 1 slots, or none', () => {
    expect(startingSlotRows(wizard)).toEqual([{ level: 1, max: 2 }]);
    expect(startingSlotRows(fighter)).toEqual([]);
  });
});
