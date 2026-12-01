import type { Json } from '@/lib/database.types';
import type { AbilityKey, SkillProficiencyLevel } from '@/lib/dnd';
import { parseSenses, sensesToJson, type Senses } from '@/lib/senses';
import { parseSheetAttacks, type SheetAttack } from '@/lib/sheet';
import type { CharacterRow } from '@/lib/types';
import type { CharacterPatch } from '@/lib/useCharacter';

export type SheetFormState = {
  name: string;
  race: string;
  class: string;
  level: number;
  background: string;
  alignment: string;
  str_score: number;
  dex_score: number;
  con_score: number;
  int_score: number;
  wis_score: number;
  cha_score: number;
  armor_class_adjust: number;
  speed: number;
  senses: Senses;
  hit_points_max: number;
  hit_dice: string;
  initiative_bonus: number;
  proficiency_bonus_adjust: number;
  saving_throw_proficiencies: AbilityKey[];
  skill_proficiencies: Record<string, SkillProficiencyLevel>;
  roll_adjustments: Record<string, number>;
  proficiencies_languages: string;
  attacks: SheetAttack[];
  spellcasting_ability: string;
  spell_save_dc_adjust: number;
  spell_attack_adjust: number;
  spells: string;
  equipment: string;
  features_traits: string;
  personality_traits: string;
  ideals: string;
  bonds: string;
  flaws: string;
  owner_user_id: string;
};

// Plain-object jsonb columns with sorted keys, so equal maps always serialize the same.
function sortedMap<V>(raw: unknown, keep: (v: unknown) => v is V): Record<string, V> {
  const out: Record<string, V> = {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out;
  for (const key of Object.keys(raw).sort()) {
    const v = (raw as Record<string, unknown>)[key];
    if (keep(v)) out[key] = v;
  }
  return out;
}

export function sortMap<V>(map: Record<string, V>): Record<string, V> {
  return sortedMap(map, (v): v is V => true);
}

const isLevel = (v: unknown): v is SkillProficiencyLevel => v === 'proficient' || v === 'expertise';
const isNonZero = (v: unknown): v is number => typeof v === 'number' && v !== 0;

export function toFormState(character: CharacterRow): SheetFormState {
  const saves = Array.isArray(character.saving_throw_proficiencies)
    ? (character.saving_throw_proficiencies as unknown as AbilityKey[])
    : [];
  return {
    name: character.name,
    race: character.race ?? '',
    class: character.class ?? '',
    level: character.level,
    background: character.background ?? '',
    alignment: character.alignment ?? '',
    str_score: character.str_score,
    dex_score: character.dex_score,
    con_score: character.con_score,
    int_score: character.int_score,
    wis_score: character.wis_score,
    cha_score: character.cha_score,
    armor_class_adjust: character.armor_class_adjust,
    speed: character.speed,
    senses: parseSenses(character.senses),
    hit_points_max: character.hit_points_max,
    hit_dice: character.hit_dice,
    initiative_bonus: character.initiative_bonus,
    proficiency_bonus_adjust: character.proficiency_bonus_adjust,
    saving_throw_proficiencies: saves,
    skill_proficiencies: sortedMap(character.skill_proficiencies, isLevel),
    roll_adjustments: sortedMap(character.roll_adjustments, isNonZero),
    proficiencies_languages: character.proficiencies_languages,
    attacks: parseSheetAttacks(character.attacks),
    spellcasting_ability: character.spellcasting_ability ?? '',
    spell_save_dc_adjust: character.spell_save_dc_adjust,
    spell_attack_adjust: character.spell_attack_adjust,
    spells: character.spells,
    equipment: character.equipment,
    features_traits: character.features_traits,
    personality_traits: character.personality_traits,
    ideals: character.ideals,
    bonds: character.bonds,
    flaws: character.flaws,
    owner_user_id: character.owner_user_id ?? '',
  };
}

const NULLABLE_TEXT = ['race', 'class', 'background', 'alignment', 'spellcasting_ability', 'owner_user_id'];
const JSON_KEYS = ['attacks', 'roll_adjustments', 'saving_throw_proficiencies', 'skill_proficiencies'];

export function toPatch(changes: Partial<SheetFormState>): CharacterPatch {
  const patch: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(changes)) {
    if (key === 'name') patch[key] = String(value).trim();
    else if (key === 'senses') patch[key] = sensesToJson(value as Senses) as Json;
    else if (NULLABLE_TEXT.includes(key)) patch[key] = value === '' ? null : value;
    else if (JSON_KEYS.includes(key)) patch[key] = value as Json;
    else patch[key] = value;
  }
  return patch as CharacterPatch;
}
