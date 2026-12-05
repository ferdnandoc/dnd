import type { MonsterAction, ParsedAction } from '@/lib/monsterActions';
import type { RollConfig } from '@/lib/spells';

/**
 * Curated automation data for the cases the book text cannot give the parsers (a damage type the
 * caster or the monster chooses, a base damage written in a different sentence, scaling that the
 * imported book data copied wrongly). Applied AFTER the parsers, so a parser that later learns a
 * case does not need this entry removed first: the override only wins for the keys it lists.
 *
 * Keep it small. Every entry is checked against the seed JSON by automationOverrides.test.ts.
 * A damage type that is the caster's choice stays empty ("") for spells, and "chosen" for monster
 * actions, so nothing downstream resists or ignores a type nobody picked.
 */

/** spell slug -> fields that replace the parsed suggestion (the rest of the suggestion is kept). */
export const SPELL_ROLL_OVERRIDES: Readonly<Record<string, RollConfig>> = {
  // Base damage is announced in a separate sentence ("The spell's base damage is 12d6"). The growth
  // of 1d6 per turn the bead stays unspent is not modelled: the player edits the dice at the table.
  'delayed-blast-fireball': { save: 'dex', damage_dice: '12d6', damage_type: 'fire', per_slot_dice: '1d6' },
  // Explosive Rune: 5d8 of Acid, Cold, Fire, Lightning or Thunder, chosen when the glyph is made.
  'glyph-of-warding': { save: 'dex', damage_dice: '5d8', per_slot_dice: '1d8' },
  // The imported 2024 book data wrote the first scaled value as the increment ("increases by 3d8").
  // The printed spells add one die of the base size per slot level.
  'bk_chromatic-orb': { per_slot_dice: '1d8' },
  'bk_conjure-fey': { per_slot_dice: '1d12' },
  'bk_dragon-s-breath': { per_slot_dice: '1d6' },
  'bk_flame-blade': { per_slot_dice: '1d6' },
};

/** monster slug -> action name -> the parsed action to use instead of the parser's reading. */
export const MONSTER_ACTION_OVERRIDES: Readonly<Record<string, Readonly<Record<string, ParsedAction>>>> = {
  // "7 (2d6) damage of the type chosen for the Draconic Origin trait": the dice are certain, the
  // type depends on the Draconic Origin the DM picked for this half-dragon.
  'half-dragon': {
    Claw: {
      kind: 'attack',
      toHit: 7,
      damage: [
        { dice: '1d4+4', type: 'slashing', conditional: false },
        { dice: '2d6', type: 'chosen', conditional: false },
      ],
      source: 'override',
    },
    "Dragon's Breath": {
      kind: 'save',
      ability: 'dex',
      dc: 14,
      damage: [{ dice: '8d6', type: 'chosen', conditional: false }],
      halfOnSuccess: true,
      source: 'override',
    },
  },
};

export function applySpellOverride(slug: string, suggested: RollConfig): RollConfig {
  const override = SPELL_ROLL_OVERRIDES[slug];
  return override ? { ...suggested, ...override } : suggested;
}

export function applyMonsterOverrides(slug: string, actions: MonsterAction[]): MonsterAction[] {
  const byName = MONSTER_ACTION_OVERRIDES[slug];
  if (!byName) return actions;
  return actions.map((a) => {
    const parsed = byName[a.name];
    return parsed ? { ...a, parsed } : a;
  });
}
