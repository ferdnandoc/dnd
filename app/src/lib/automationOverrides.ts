import type { MonsterAction, ParsedAction } from '@/lib/monsterActions';
import { parseRollConfig, suggestSpellRolls, type RollConfig } from '@/lib/spells';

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
  // The 2d4 Fire is what burning webs deal, not the spell itself: being caught costs no hit points.
  web: { save: 'dex', damage_dice: '', damage_type: '' },
  bk_web: { save: 'dex', damage_dice: '', damage_type: '' },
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

/** What a spell's text says it rolls. Marked as a suggestion until the player confirms it. */
export function suggestedRollConfig(spell: { slug: string; level: number; description: string | null; higher_levels: string | null }): RollConfig {
  return { ...applySpellOverride(spell.slug, suggestSpellRolls(spell)), confirmed: false };
}

/**
 * The rolls of a spell on the sheet. A row that was never set up is `{}`: the spells of a character
 * imported from the library arrive like that. It gets the same suggestion a spell added by hand
 * does. Anything else was suggested or edited on the sheet and is kept as stored.
 */
export function sheetRollConfig(stored: unknown, spell: Parameters<typeof suggestedRollConfig>[0] | null): RollConfig {
  const neverSet = typeof stored === 'object' && stored !== null && Object.keys(stored).length === 0;
  return spell && neverSet ? suggestedRollConfig(spell) : parseRollConfig(stored);
}

export function applyMonsterOverrides(slug: string, actions: MonsterAction[]): MonsterAction[] {
  const byName = MONSTER_ACTION_OVERRIDES[slug];
  if (!byName) return actions;
  return actions.map((a) => {
    const parsed = byName[a.name];
    return parsed ? { ...a, parsed } : a;
  });
}
