import type { Database } from '@/lib/database.types';
import type { TypedKind } from './compendium/kinds';

type Tables = Database['public']['Tables'];

export type CreatureSize = 'tiny' | 'small' | 'medium' | 'large' | 'huge' | 'gargantuan';

export const CREATURE_SIZES: CreatureSize[] = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'];

export const CREATURE_SIZE_LABEL: Record<CreatureSize, string> = {
  tiny: 'Tiny',
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
  huge: 'Huge',
  gargantuan: 'Gargantuan',
};

/**
 * D&D 5e/5.5e "Size Categories" space table (unchanged 2014 -> 2024): how
 * many 5ft grid cells a creature's token occupies per side. Tiny creatures
 * share a cell (rendered at half size), Small and Medium both take exactly
 * one cell, and Large+ take a square footprint of increasing size.
 */
export const CREATURE_SIZE_TOKEN_CELLS: Record<CreatureSize, number> = {
  tiny: 0.5,
  small: 1,
  medium: 1,
  large: 2,
  huge: 3,
  gargantuan: 4,
};

export function isCreatureSize(value: string | null | undefined): value is CreatureSize {
  return !!value && (CREATURE_SIZES as string[]).includes(value);
}

export function tokenCellsForSize(size: string | null | undefined): number {
  return isCreatureSize(size) ? CREATURE_SIZE_TOKEN_CELLS[size] : 1;
}

export function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export type CompendiumMonsterRow = Tables['compendium_monsters']['Row'];
export type CompendiumMonsterInsert = Tables['compendium_monsters']['Insert'];
export type CompendiumSpellRow = Tables['compendium_spells']['Row'];
export type CompendiumSpellInsert = Tables['compendium_spells']['Insert'];
export type CompendiumItemRow = Tables['compendium_items']['Row'];
export type CompendiumItemInsert = Tables['compendium_items']['Insert'];

export type CompendiumEntryRow = Tables['compendium_entries']['Row'];
export type CompendiumEntryInsert = Tables['compendium_entries']['Insert'];
export type CompendiumPackRow = Tables['compendium_packs']['Row'];
export type CompendiumIndexRow = Database['public']['Views']['compendium_index']['Row'];

export type CompendiumEntityKind = TypedKind;

export const COMPENDIUM_TABLE: Record<CompendiumEntityKind, 'compendium_monsters' | 'compendium_spells' | 'compendium_items'> = {
  monster: 'compendium_monsters',
  spell: 'compendium_spells',
  item: 'compendium_items',
};

export const COMPENDIUM_LABEL: Record<CompendiumEntityKind, string> = {
  monster: 'Monsters',
  spell: 'Spells',
  item: 'Items',
};

/** Example row shown to the admin as a paste-in-JSON template for bulk import. */
export const COMPENDIUM_EXAMPLE: Record<CompendiumEntityKind, object> = {
  monster: {
    name: 'Goblin',
    size: 'small',
    creature_type: 'fiend',
    alignment: 'neutral evil',
    armor_class: 15,
    hit_points: 7,
    hit_dice: '2d6',
    speed: { walk: 30 },
    str_score: 8,
    dex_score: 14,
    con_score: 10,
    int_score: 10,
    wis_score: 8,
    cha_score: 8,
    senses: { darkvision: 60, passive_perception: 9 },
    languages: 'Common, Goblin',
    challenge_rating: '1/4',
    challenge_rating_decimal: 0.25,
    xp: 50,
    proficiency_bonus: 2,
    traits: [{ name: 'Nimble Escape', desc: 'The goblin can take the Disengage or Hide action as a bonus action.' }],
    actions: [{ name: 'Scimitar', desc: 'Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Slashing damage.' }],
  },
  spell: {
    name: 'Fireball',
    level: 3,
    school: 'evocation',
    casting_time: 'action',
    range_text: '150 feet',
    ritual: false,
    verbal: true,
    somatic: true,
    material: true,
    material_note: 'a tiny ball of bat guano and sulfur',
    concentration: false,
    duration: 'instantaneous',
    classes: ['Sorcerer', 'Wizard'],
    description: 'A bright streak flashes to a point you choose within range and blossoms with a low roar into a fiery explosion...',
    higher_levels: 'The damage increases by 1d6 for each spell slot level above 3.',
  },
  item: {
    name: 'Longsword',
    category: 'weapon',
    cost_gp: 15,
    weight_lb: 3,
    requires_attunement: false,
    description: 'A versatile martial melee weapon.',
    weapon_detail: { damage_dice: '1d8', damage_type: 'slashing', properties: ['versatile (1d10)'] },
  },
};
