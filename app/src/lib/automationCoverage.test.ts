import { describe, expect, it } from 'vitest';
import {
  classifyMonsterAction,
  classifySpell,
  countCategories,
  isHealingText,
  spellHasUnsuggestedDice,
} from '@/lib/automationCoverage';
import { loadMonsterEntries, loadSpellEntries } from '../../scripts/auditData';

// Floors measured on the local seed data on 2026-12-05. Raise them when coverage improves; never lower them.
export const AUTOMATED_FLOORS = {
  srdMonsterActions: 528,
  srdSpells: 91,
  booksMonsterActions: 2048,
  booksSpells: 196,
} as const;

describe('classifyMonsterAction', () => {
  it('classifies an attack with damage as automated', () => {
    const raw = { name: 'Bite', desc: 'Melee Attack Roll: +5, reach 5 ft. Hit: 7 (1d8 + 3) Piercing damage.' };
    expect(classifyMonsterAction(raw)).toBe('automated');
  });

  it('classifies a save with damage as automated', () => {
    const raw = {
      name: 'Breath',
      desc: 'Dexterity Saving Throw: DC 13, each creature in a 15-foot cone. Failure: 14 (4d6) Fire damage. Success: Half damage.',
    };
    expect(classifyMonsterAction(raw)).toBe('automated');
  });

  it('classifies an attack without damage parts as automated_no_damage', () => {
    const raw = { name: 'Touch', desc: 'Melee Attack Roll: +4, reach 5 ft. Hit: The target is Paralyzed.' };
    expect(classifyMonsterAction(raw)).toBe('automated_no_damage');
  });

  it('classifies a save without damage as automated_no_damage', () => {
    const raw = { name: 'Gaze', desc: 'Wisdom Saving Throw: DC 12, one creature. Failure: The target is Frightened.' };
    expect(classifyMonsterAction(raw)).toBe('automated_no_damage');
  });

  it('classifies Multiattack before anything else', () => {
    const raw = { name: 'Multiattack', desc: 'The orc makes two attacks. Melee Attack Roll: +5. Hit: 5 (1d6 + 2) Slashing damage.' };
    expect(classifyMonsterAction(raw)).toBe('multiattack');
  });

  it('classifies healing and temporary hit points', () => {
    expect(classifyMonsterAction({ name: 'Mend', desc: 'The troll regains 10 (3d6) Hit Points.' })).toBe('healing_or_temp_hp');
    expect(classifyMonsterAction({ name: 'Ward', desc: 'The mage gains 8 (2d6 + 1) Temporary Hit Points.' })).toBe('healing_or_temp_hp');
  });

  it('classifies unrecognized dice text as other_with_dice', () => {
    expect(classifyMonsterAction({ name: 'Swallow', desc: 'The worm swallows a creature, which takes 6 (1d12) acid damage each turn.' })).toBe('other_with_dice');
  });

  it('classifies utility text as no_dice', () => {
    expect(classifyMonsterAction({ name: 'Shapechange', desc: 'The dragon magically changes into a humanoid.' })).toBe('no_dice');
  });

  it('returns null for malformed actions', () => {
    expect(classifyMonsterAction({ name: 'No desc' })).toBeNull();
    expect(classifyMonsterAction(null)).toBeNull();
  });
});

describe('classifySpell', () => {
  it('classifies an attack spell with damage as automated', () => {
    const spell = { description: 'Make a ranged spell attack. On a hit, the target takes 1d10 Fire damage.', higher_levels: null };
    expect(classifySpell(spell)).toBe('automated');
  });

  it('classifies a save spell with damage as automated', () => {
    const spell = { description: 'Each creature makes a Dexterity saving throw, taking 8d6 Fire damage on a failure.', higher_levels: null };
    expect(classifySpell(spell)).toBe('automated');
  });

  it('classifies a save spell without damage as automated_no_damage', () => {
    const spell = { description: 'The target must succeed on a Wisdom saving throw or be charmed.', higher_levels: null };
    expect(classifySpell(spell)).toBe('automated_no_damage');
  });

  it('classifies healing spells', () => {
    const spell = { description: 'A creature you touch regains a number of Hit Points equal to 2d8 + your spellcasting modifier.', higher_levels: null };
    expect(classifySpell(spell)).toBe('healing_or_temp_hp');
  });

  it('classifies unrecognized dice and utility spells', () => {
    expect(classifySpell({ description: 'The target takes 3d8 damage of a type you choose.', higher_levels: null })).toBe('other_with_dice');
    expect(classifySpell({ description: 'You create a light.', higher_levels: null })).toBe('no_dice');
    expect(classifySpell({ description: null, higher_levels: null })).toBe('no_dice');
  });

  it('flags spells with dice in the text and no suggested dice', () => {
    expect(spellHasUnsuggestedDice({ description: 'The target takes 3d8 damage of a type you choose.', higher_levels: null })).toBe(true);
    expect(spellHasUnsuggestedDice({ description: 'Takes 2d6 Fire damage.', higher_levels: null })).toBe(false);
  });
});

describe('helpers', () => {
  it('detects healing text', () => {
    expect(isHealingText('regains 5 hit points')).toBe(true);
    expect(isHealingText('deals 5 fire damage')).toBe(false);
  });

  it('counts categories', () => {
    const counts = countCategories(['automated', 'automated', 'no_dice']);
    expect(counts.automated).toBe(2);
    expect(counts.no_dice).toBe(1);
    expect(counts.multiattack).toBe(0);
  });
});

describe('automation coverage regression on local seed data', () => {
  const count = (cats: string[]) => cats.filter((c) => c === 'automated').length;

  it('keeps monster action coverage above the floor', () => {
    expect(count(loadMonsterEntries('srd').entries.map((e) => e.category))).toBeGreaterThanOrEqual(AUTOMATED_FLOORS.srdMonsterActions);
    expect(count(loadMonsterEntries('books').entries.map((e) => e.category))).toBeGreaterThanOrEqual(AUTOMATED_FLOORS.booksMonsterActions);
  });

  it('keeps spell coverage above the floor', () => {
    expect(count(loadSpellEntries('srd').map((e) => e.category))).toBeGreaterThanOrEqual(AUTOMATED_FLOORS.srdSpells);
    expect(count(loadSpellEntries('books').map((e) => e.category))).toBeGreaterThanOrEqual(AUTOMATED_FLOORS.booksSpells);
  });
});
