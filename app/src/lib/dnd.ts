import type { CharacterRow } from '@/lib/types';

export type AbilityKey = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
export type SkillProficiencyLevel = 'proficient' | 'expertise';

export const ABILITIES: { key: AbilityKey; label: string }[] = [
  { key: 'str', label: 'Força' },
  { key: 'dex', label: 'Destreza' },
  { key: 'con', label: 'Constituição' },
  { key: 'int', label: 'Inteligência' },
  { key: 'wis', label: 'Sabedoria' },
  { key: 'cha', label: 'Carisma' },
];

export const SKILLS: { key: string; label: string; ability: AbilityKey }[] = [
  { key: 'acrobatics', label: 'Acrobacia', ability: 'dex' },
  { key: 'animal_handling', label: 'Adestrar Animais', ability: 'wis' },
  { key: 'arcana', label: 'Arcanismo', ability: 'int' },
  { key: 'athletics', label: 'Atletismo', ability: 'str' },
  { key: 'deception', label: 'Enganação', ability: 'cha' },
  { key: 'history', label: 'História', ability: 'int' },
  { key: 'insight', label: 'Intuição', ability: 'wis' },
  { key: 'intimidation', label: 'Intimidação', ability: 'cha' },
  { key: 'investigation', label: 'Investigação', ability: 'int' },
  { key: 'medicine', label: 'Medicina', ability: 'wis' },
  { key: 'nature', label: 'Natureza', ability: 'int' },
  { key: 'perception', label: 'Percepção', ability: 'wis' },
  { key: 'performance', label: 'Atuação', ability: 'cha' },
  { key: 'persuasion', label: 'Persuasão', ability: 'cha' },
  { key: 'religion', label: 'Religião', ability: 'int' },
  { key: 'sleight_of_hand', label: 'Prestidigitação', ability: 'dex' },
  { key: 'stealth', label: 'Furtividade', ability: 'dex' },
  { key: 'survival', label: 'Sobrevivência', ability: 'wis' },
];

export function abilityScoreOf(character: CharacterRow, ability: AbilityKey): number {
  return character[`${ability}_score` as const];
}

export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function formatModifier(mod: number): string {
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

export function isSavingThrowProficient(character: CharacterRow, ability: AbilityKey): boolean {
  const list = (character.saving_throw_proficiencies as unknown as string[] | null) ?? [];
  return list.includes(ability);
}

export function savingThrowBonus(character: CharacterRow, ability: AbilityKey): number {
  const mod = abilityModifier(abilityScoreOf(character, ability));
  return mod + (isSavingThrowProficient(character, ability) ? character.proficiency_bonus : 0);
}

export function skillProficiencyOf(character: CharacterRow, skillKey: string): SkillProficiencyLevel | null {
  const map = (character.skill_proficiencies as unknown as Record<string, SkillProficiencyLevel> | null) ?? {};
  return map[skillKey] ?? null;
}

export function skillBonus(character: CharacterRow, skillKey: string): number {
  const skill = SKILLS.find((s) => s.key === skillKey);
  if (!skill) return 0;
  const mod = abilityModifier(abilityScoreOf(character, skill.ability));
  const proficiency = skillProficiencyOf(character, skillKey);
  const proficiencyBonus =
    proficiency === 'expertise' ? character.proficiency_bonus * 2 : proficiency === 'proficient' ? character.proficiency_bonus : 0;
  return mod + proficiencyBonus;
}

export function passivePerception(character: CharacterRow): number {
  return 10 + skillBonus(character, 'perception');
}

export function initiativeBonus(character: CharacterRow): number {
  return abilityModifier(abilityScoreOf(character, 'dex')) + character.initiative_bonus;
}

export type Attack = { name: string; bonus: string; damage: string };

export function parseAttacks(character: CharacterRow): Attack[] {
  const raw = (character.attacks as unknown as Attack[] | null) ?? [];
  return Array.isArray(raw) ? raw : [];
}
