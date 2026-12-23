import { ABILITIES, type AbilityKey } from '@/lib/dnd';
import { STANDARD_ARRAY, type AbilityScores, type BonusPlan } from './abilities';
import type { BackgroundRef, ClassRef, CreatorDraft, StartingOption } from './build';
import { needsSpellPicks, spellBudget, spellsForClass, type SpellOption } from './spells';

/**
 * Suggested starting choices per class (the "quick build"). Pure. Every function returns a patch
 * for the creator draft; the player can change each value afterwards, and the normal validation
 * still decides whether the draft is complete. Level 1 only.
 *
 * The tables are keyed by the class name in lower case. A class that is not in them (a homebrew
 * or typed class) falls back to its own data: primary abilities, saving throws, first options.
 */

const ABILITY_ORDER: Record<string, AbilityKey[]> = {
  barbarian: ['str', 'con', 'dex', 'wis', 'cha', 'int'],
  bard: ['cha', 'dex', 'con', 'wis', 'int', 'str'],
  cleric: ['wis', 'con', 'str', 'cha', 'dex', 'int'],
  druid: ['wis', 'con', 'dex', 'int', 'cha', 'str'],
  fighter: ['str', 'con', 'dex', 'wis', 'cha', 'int'],
  monk: ['dex', 'wis', 'con', 'str', 'cha', 'int'],
  paladin: ['str', 'cha', 'con', 'wis', 'dex', 'int'],
  ranger: ['dex', 'wis', 'con', 'str', 'int', 'cha'],
  rogue: ['dex', 'con', 'cha', 'int', 'wis', 'str'],
  sorcerer: ['cha', 'con', 'dex', 'wis', 'int', 'str'],
  warlock: ['cha', 'con', 'dex', 'wis', 'int', 'str'],
  wizard: ['int', 'con', 'dex', 'wis', 'cha', 'str'],
};

const SKILL_ORDER: Record<string, string[]> = {
  barbarian: ['athletics', 'perception', 'survival', 'intimidation', 'animal_handling', 'nature'],
  bard: ['persuasion', 'performance', 'deception', 'insight', 'perception', 'acrobatics', 'sleight_of_hand'],
  cleric: ['insight', 'medicine', 'persuasion', 'religion', 'history'],
  druid: ['perception', 'nature', 'survival', 'medicine', 'insight', 'animal_handling', 'arcana'],
  fighter: ['athletics', 'perception', 'acrobatics', 'intimidation', 'insight', 'survival'],
  monk: ['acrobatics', 'stealth', 'athletics', 'insight', 'history', 'religion'],
  paladin: ['athletics', 'persuasion', 'insight', 'intimidation', 'religion', 'medicine'],
  ranger: ['stealth', 'perception', 'survival', 'nature', 'athletics', 'insight', 'animal_handling'],
  rogue: ['stealth', 'perception', 'sleight_of_hand', 'acrobatics', 'deception', 'investigation', 'insight', 'persuasion'],
  sorcerer: ['persuasion', 'arcana', 'insight', 'deception', 'intimidation', 'religion'],
  warlock: ['arcana', 'deception', 'investigation', 'intimidation', 'history', 'nature'],
  wizard: ['arcana', 'investigation', 'insight', 'history', 'medicine', 'religion'],
};

const CANTRIPS: Record<string, string[]> = {
  bard: ['Vicious Mockery', 'Minor Illusion', 'Mage Hand', 'Prestidigitation'],
  cleric: ['Sacred Flame', 'Guidance', 'Spare the Dying', 'Light'],
  druid: ['Produce Flame', 'Guidance', 'Shillelagh', 'Druidcraft'],
  sorcerer: ['Fire Bolt', 'Prestidigitation', 'Mage Hand', 'Minor Illusion', 'Ray of Frost', 'Light'],
  warlock: ['Eldritch Blast', 'Minor Illusion', 'Prestidigitation', 'Mage Hand'],
  wizard: ['Fire Bolt', 'Mage Hand', 'Prestidigitation', 'Minor Illusion', 'Ray of Frost', 'Light'],
};

const LEVEL1_SPELLS: Record<string, string[]> = {
  bard: ['Healing Word', 'Dissonant Whispers', 'Faerie Fire', 'Thunderwave', 'Charm Person', 'Heroism', 'Cure Wounds'],
  cleric: ['Bless', 'Cure Wounds', 'Guiding Bolt', 'Healing Word', 'Shield of Faith', 'Sanctuary', 'Command'],
  druid: ['Healing Word', 'Entangle', 'Goodberry', 'Thunderwave', 'Cure Wounds', 'Faerie Fire', 'Fog Cloud'],
  paladin: ['Bless', 'Cure Wounds', 'Shield of Faith', 'Divine Favor', 'Command', 'Heroism'],
  ranger: ["Hunter's Mark", 'Cure Wounds', 'Goodberry', 'Fog Cloud', 'Entangle', 'Longstrider'],
  sorcerer: ['Shield', 'Magic Missile', 'Burning Hands', 'Sleep', 'Charm Person', 'Chromatic Orb'],
  warlock: ['Hex', 'Armor of Agathys', 'Hellish Rebuke', 'Charm Person', 'Witch Bolt'],
  wizard: ['Shield', 'Magic Missile', 'Mage Armor', 'Sleep', 'Find Familiar', 'Detect Magic', 'Burning Hands', 'Thunderwave'],
};

/** "Hunter's Mark" and "Hunter’s Mark" compare equal; case and spacing do not matter. */
function norm(s: string): string {
  return s.toLowerCase().replace(/[’`']/g, "'").replace(/\s+/g, ' ').trim();
}

/** The class key for the tables: the name, or the slug without its pack prefix ("srd_wizard"). */
function classKey(cls: ClassRef): string {
  const byName = norm(cls.name);
  if (byName in ABILITY_ORDER) return byName;
  const bySlug = norm(cls.slug.replace(/^[a-z0-9]+_/, ''));
  return bySlug in ABILITY_ORDER ? bySlug : byName;
}

/** Abilities from most to least important for the class. Always all six, each once. */
export function abilityPriority(cls: ClassRef): AbilityKey[] {
  const known = ABILITY_ORDER[classKey(cls)];
  if (known) return [...known];
  // Fallback: primary abilities, then Constitution, then the saving throws, then the rest.
  const seed: AbilityKey[] = [...(cls.primary_abilities ?? []), 'con', ...cls.saving_throw_proficiencies];
  const out: AbilityKey[] = [];
  for (const k of [...seed, ...ABILITIES.map((a) => a.key)]) if (!out.includes(k)) out.push(k);
  return out;
}

/**
 * Standard array placed by class priority, and the background bonus on the abilities the class
 * values most among those the background offers (+2 on the best, +1 on the next).
 * Returns null when the background offers no ability at all and is not a "free" one.
 */
export function suggestAbilities(
  cls: ClassRef,
  bg: BackgroundRef,
): Pick<CreatorDraft, 'abilityMethod' | 'baseScores' | 'rolledPool' | 'bonusPlan'> | null {
  const order = abilityPriority(cls);
  const scores = {} as AbilityScores;
  order.forEach((key, i) => {
    scores[key] = STANDARD_ARRAY[i];
  });

  const offered = bg.bonus_free || bg.ability_score_options.length === 0 ? order : order.filter((k) => bg.ability_score_options.includes(k));
  if (offered.length < 2) return null;
  const bonusPlan: BonusPlan = { mode: 'two-one', plusTwo: offered[0], plusOne: offered[1] };
  return { abilityMethod: 'standard', baseScores: scores, rolledPool: [], bonusPlan };
}

/** The class skills to train: the class's favourites first, never one the background already gives. */
export function suggestSkills(cls: ClassRef, bg: BackgroundRef): string[] {
  const { count, from } = cls.skill_choices;
  const free = (k: string) => from.includes(k) && !bg.skill_proficiencies.includes(k);
  const preferred = (SKILL_ORDER[classKey(cls)] ?? []).filter(free);
  const rest = from.filter((k) => free(k) && !preferred.includes(k));
  return [...preferred, ...rest].slice(0, count);
}

/** The first option that gives items (not only gold), or the first option, or null when there are none. */
export function suggestEquipmentOption(options: StartingOption[] | undefined): string | null {
  if (!options || options.length === 0) return null;
  return (options.find((o) => o.items.length > 0) ?? options[0]).option;
}

/**
 * Starting spells: the class's favourites that exist in the compendium first, then the rest of the
 * list by name, up to the same budget that `validateSpellPicks` asks for. Null for a class that
 * picks nothing at level 1, or when `all` has no spell for it.
 */
export function suggestSpells(cls: ClassRef, all: SpellOption[]): { cantrips: string[]; spells: string[] } | null {
  if (!needsSpellPicks(cls)) return null;
  const budget = spellBudget(cls);
  if (!budget) return null;
  const lists = spellsForClass(cls, all);
  if (lists.cantrips.length === 0 && lists.level1.length === 0) return null;
  const take = (pool: SpellOption[], favourites: string[], want: number): string[] => {
    const wanted = Math.min(want, pool.length);
    const picked: string[] = [];
    for (const name of favourites) {
      const hit = pool.find((s) => norm(s.name) === norm(name));
      if (hit && !picked.includes(hit.slug)) picked.push(hit.slug);
    }
    for (const s of pool) if (!picked.includes(s.slug)) picked.push(s.slug);
    return picked.slice(0, wanted);
  };
  const key = classKey(cls);
  return {
    cantrips: take(lists.cantrips, CANTRIPS[key] ?? [], budget.cantrips),
    spells: take(lists.level1, LEVEL1_SPELLS[key] ?? [], budget.spells),
  };
}

/** Everything at once, for the "Quick build" button. Parts that cannot be suggested are left out. */
export function suggestDraft(cls: ClassRef, bg: BackgroundRef, spellOptions: SpellOption[]): Partial<CreatorDraft> {
  const patch: Partial<CreatorDraft> = {};
  const abilities = suggestAbilities(cls, bg);
  if (abilities) Object.assign(patch, abilities);
  patch.skillChoices = suggestSkills(cls, bg);
  const classEquipment = suggestEquipmentOption(cls.starting_equipment);
  if (classEquipment !== null) patch.classEquipment = classEquipment;
  const backgroundEquipment = suggestEquipmentOption(bg.starting_equipment);
  if (backgroundEquipment !== null) patch.backgroundEquipment = backgroundEquipment;
  const spells = suggestSpells(cls, spellOptions);
  if (spells) {
    patch.cantrips = spells.cantrips;
    patch.spells = spells.spells;
  }
  return patch;
}
