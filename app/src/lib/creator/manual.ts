import type { AbilityKey } from '@/lib/dnd';
import { SKILLS } from '@/lib/dnd';
import type { BackgroundRef, ClassRef, SpeciesRef } from './build';

/**
 * A species, class or background that is not in the compendium (typed with "Other...") cannot
 * be calculated from data, so the creator asks for the few numbers it needs. These are the refs
 * built from that manual input. Pure.
 */

export const MANUAL_SLUG = '__manual__';

export type ManualSpecies = { speed: number };
export type ManualClass = {
  hitDie: 6 | 8 | 10 | 12;
  saves: AbilityKey[];
  skillCount: number;
  /** The spellcasting ability, or null for a class that does not cast. */
  casterAbility: AbilityKey | null;
};
export type ManualBackground = { abilities: AbilityKey[]; skills: string[] };

export const EMPTY_MANUAL_SPECIES: ManualSpecies = { speed: 30 };
export const EMPTY_MANUAL_CLASS: ManualClass = { hitDie: 8, saves: [], skillCount: 2, casterAbility: null };
export const EMPTY_MANUAL_BACKGROUND: ManualBackground = { abilities: [], skills: [] };

export function manualSpeciesProblem(m: ManualSpecies): string | null {
  return Number.isInteger(m.speed) && m.speed >= 0 && m.speed <= 120 ? null : 'Enter a speed from 0 to 120 feet.';
}

export function manualClassProblem(m: ManualClass): string | null {
  if (new Set(m.saves).size !== 2) return 'Pick the two saving throws of the class.';
  if (!Number.isInteger(m.skillCount) || m.skillCount < 0 || m.skillCount > 6) return 'Enter how many skills the class picks (0 to 6).';
  return null;
}

export function manualBackgroundProblem(m: ManualBackground): string | null {
  if (new Set(m.abilities).size !== 3) return 'Pick the three abilities the background offers.';
  if (new Set(m.skills).size !== 2) return 'Pick the two skills the background gives.';
  return null;
}

export function manualSpeciesRef(name: string, m: ManualSpecies): SpeciesRef {
  return { slug: MANUAL_SLUG, name: name.trim(), speed: { walk: m.speed } };
}

export function manualClassRef(name: string, m: ManualClass): ClassRef {
  return {
    slug: MANUAL_SLUG,
    name: name.trim(),
    hit_die: m.hitDie,
    saving_throw_proficiencies: [...m.saves],
    skill_choices: { count: m.skillCount, from: SKILLS.map((s) => s.key) },
    starting_equipment: [],
    spellcasting: m.casterAbility ? { ability: m.casterAbility } : null,
  };
}

export function manualBackgroundRef(name: string, m: ManualBackground): BackgroundRef {
  return {
    slug: MANUAL_SLUG,
    name: name.trim(),
    skill_proficiencies: [...m.skills],
    ability_score_options: [...m.abilities],
    starting_equipment: [],
  };
}
