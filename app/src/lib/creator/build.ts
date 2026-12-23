import { ABILITIES, abilityModifier, type AbilityKey } from '@/lib/dnd';
import {
  POINT_BUY_BUDGET,
  STANDARD_ARRAY,
  applyBackgroundBonus,
  pointBuyCost,
  validateBackgroundBonus,
  validateManualScores,
  validatePool,
  type AbilityScores,
  type BonusPlan,
  type Result,
} from './abilities';

/**
 * Turns the choices of the character creator into the row of the `characters` table and the
 * starting items. Pure: no React, no Supabase. The refs are the compendium entries the player
 * picked (structural subsets of the class, background and species records).
 */

export type StartingOption = { option: string; items: { slug: string; quantity: number }[]; gold_gp?: number };

export type ClassRef = {
  slug: string;
  name: string;
  hit_die: 6 | 8 | 10 | 12;
  /** The abilities the class leans on, when the record lists them (display only). */
  primary_abilities?: AbilityKey[];
  saving_throw_proficiencies: AbilityKey[];
  skill_choices: { count: number; from: string[] };
  starting_equipment: StartingOption[];
  spellcasting?: SpellcastingRef | null;
  /** The level at which the class gives its subclass, when the record says so. */
  subclass_level?: number;
  /** Names of the level 1 features (display only). */
  first_features?: string[];
};

/** A subclass picked ahead of time. A typed one has no level and no features. */
export type SubclassRef = {
  slug: string;
  name: string;
  /** The level of its first feature, or null when unknown. */
  level: number | null;
  /** Feature names, in level order (display only). */
  features: string[];
};

/** What the creator needs of a class's level 1 spellcasting. Missing numbers mean "not in the data". */
export type SpellcastingRef = {
  ability: AbilityKey;
  /** The class list the spells come from (the class name when absent). */
  spell_list?: string;
  /** Cantrips known at level 1. */
  cantrips?: number;
  /** Prepared (or known) level 1 spells at level 1. */
  spells?: number;
  /** Level 1 spell slots at level 1. */
  slots?: number;
};

export type BackgroundRef = {
  slug: string;
  name: string;
  skill_proficiencies: string[];
  ability_score_options: AbilityKey[];
  origin_feat_slug?: string;
  starting_equipment?: StartingOption[];
  /** True when the background gives no ability options (a 2014 one): +2/+1 on any ability, no "+1 on three". */
  bonus_free?: boolean;
};

export type SpeciesRef = {
  slug: string;
  name: string;
  speed: { walk: number };
  /** Trait names (display only). */
  traits?: string[];
};

export type AbilityMethod = 'manual' | 'standard' | 'point-buy' | 'rolled';

export type CreatorDraft = {
  name: string;
  speciesSlug: string | null;
  backgroundSlug: string | null;
  classSlug: string | null;
  /** Optional: the subclass the player plans to take. Most classes only give it at level 3. */
  subclassSlug?: string | null;
  abilityMethod: AbilityMethod;
  /** Scores before the background bonus. Partial while the player is still choosing. */
  baseScores: Partial<Record<AbilityKey, number>>;
  /** The six totals the player rolled, when the method is `rolled`. */
  rolledPool: number[];
  bonusPlan: BonusPlan | null;
  skillChoices: string[];
  classEquipment: string | null;
  backgroundEquipment: string | null;
  /** Level 1 spells picked from the class list (slugs). Absent for classes without spellcasting. */
  cantrips?: string[];
  spells?: string[];
  /** Optional details of the last step. */
  alignment?: string;
  extraEquipment?: string;
  personality?: { traits?: string; ideals?: string; bonds?: string; flaws?: string };
};

export type CharacterInsert = {
  name: string;
  race: string;
  class: string;
  background: string;
  level: 1;
  str_score: number;
  dex_score: number;
  con_score: number;
  int_score: number;
  wis_score: number;
  cha_score: number;
  hit_dice: string;
  hit_points_max: number;
  hit_points_current: number;
  speed: number;
  saving_throw_proficiencies: AbilityKey[];
  skill_proficiencies: Record<string, 'proficient'>;
  spellcasting_ability: AbilityKey | null;
  equipment: string;
  features_traits: string;
  alignment: string | null;
  personality_traits: string;
  ideals: string;
  bonds: string;
  flaws: string;
};

export type ItemInsert = { item_slug: string; quantity: number };

export type BuildResult =
  | { ok: true; character: CharacterInsert; items: ItemInsert[]; goldGp: number }
  | { ok: false; errors: string[] };

export function hitPointsAtFirstLevel(hitDie: number, conScore: number): number {
  return Math.max(1, hitDie + abilityModifier(conScore));
}

/** The background bonus rules, plus: a background without ability options cannot give "+1 on three". */
export function validateBonusForBackground(plan: BonusPlan, bg: BackgroundRef): Result {
  if (bg.bonus_free && plan.mode === 'one-each') return { ok: false, error: 'Put the +2 and the +1 on two abilities.' };
  return validateBackgroundBonus(plan, bg.ability_score_options);
}

const skillName = (key: string) => key.replace(/_/g, ' ');

/** Class skills are chosen from its list, never repeat, and never overlap the background's. */
export function validateSkillChoices(chosen: string[], cls: ClassRef, bg: BackgroundRef): Result {
  const { count, from } = cls.skill_choices;
  if (chosen.length !== count) return { ok: false, error: `Choose ${count} ${count === 1 ? 'skill' : 'skills'}.` };
  if (new Set(chosen).size !== chosen.length) return { ok: false, error: 'Pick each skill only once.' };
  for (const skill of chosen) {
    if (!from.includes(skill)) return { ok: false, error: 'Pick skills from the class list.' };
    if (bg.skill_proficiencies.includes(skill)) {
      return { ok: false, error: `The background already gives you ${skillName(skill)}. Pick another skill.` };
    }
  }
  return { ok: true };
}

export function pickEquipment(options: StartingOption[] | undefined, key: string | null): StartingOption | null {
  if (!options || key === null) return null;
  return options.find((o) => o.option === key) ?? null;
}

export function validateScores(draft: CreatorDraft): Result {
  const base = draft.baseScores;
  if (draft.abilityMethod === 'manual') return validateManualScores(base);
  if (ABILITIES.some((a) => typeof base[a.key] !== 'number')) return { ok: false, error: 'Assign a value to every ability.' };
  if (draft.abilityMethod === 'standard') return validatePool(base, STANDARD_ARRAY);
  if (draft.abilityMethod === 'rolled') return validatePool(base, draft.rolledPool);
  const cost = pointBuyCost(base as AbilityScores);
  if (cost === null || cost > POINT_BUY_BUDGET) {
    return { ok: false, error: `Spend at most ${POINT_BUY_BUDGET} points, with each score from 8 to 15.` };
  }
  return { ok: true };
}

/**
 * The level at which this class gives the subclass. The class decides: a 2014 subclass whose first
 * feature is at level 1 still arrives at level 3 on a 2024 class. Null when neither says.
 */
export function subclassLevel(cls: Pick<ClassRef, 'subclass_level'> | null, sub: Pick<SubclassRef, 'level'> | null): number | null {
  return cls?.subclass_level ?? sub?.level ?? null;
}

/** The line for "Features & Traits", or '' without a subclass. It is a plan until the class gives it. */
export function subclassLine(cls: Pick<ClassRef, 'subclass_level'>, sub: SubclassRef | null | undefined): string {
  const name = sub?.name.trim();
  if (!sub || !name) return '';
  const level = subclassLevel(cls, sub);
  if (level === 1) return `Subclass: ${name}`;
  return `Planned subclass: ${name}${level === null ? '' : ` (level ${level})`}`;
}

export function buildCharacter(
  draft: CreatorDraft,
  refs: { cls: ClassRef; bg: BackgroundRef; species: SpeciesRef; subclass?: SubclassRef | null },
): BuildResult {
  const { cls, bg, species } = refs;
  const errors: string[] = [];
  const fail = (r: Result) => {
    if (!r.ok) errors.push(r.error);
  };

  const name = draft.name.trim();
  if (!name) errors.push('Give the character a name.');

  const scoresCheck = validateScores(draft);
  fail(scoresCheck);

  if (!draft.bonusPlan) errors.push('Choose how the background raises your abilities.');
  else fail(validateBonusForBackground(draft.bonusPlan, bg));

  fail(validateSkillChoices(draft.skillChoices, cls, bg));

  const classOption = pickEquipment(cls.starting_equipment, draft.classEquipment);
  if (cls.starting_equipment.length > 0 && !classOption) errors.push('Choose the starting equipment of your class.');
  const bgOption = pickEquipment(bg.starting_equipment, draft.backgroundEquipment);
  if ((bg.starting_equipment?.length ?? 0) > 0 && !bgOption) errors.push('Choose the starting equipment of your background.');

  if (errors.length > 0 || !draft.bonusPlan) return { ok: false, errors };

  const final = applyBackgroundBonus(draft.baseScores as AbilityScores, draft.bonusPlan, bg.ability_score_options);

  const merged = new Map<string, number>();
  let goldGp = 0;
  for (const option of [classOption, bgOption]) {
    if (!option) continue;
    goldGp += option.gold_gp ?? 0;
    for (const item of option.items) merged.set(item.slug, (merged.get(item.slug) ?? 0) + item.quantity);
  }

  const skills: Record<string, 'proficient'> = {};
  for (const skill of [...bg.skill_proficiencies, ...draft.skillChoices]) skills[skill] = 'proficient';

  const hp = hitPointsAtFirstLevel(cls.hit_die, final.con);
  return {
    ok: true,
    goldGp,
    items: [...merged].map(([item_slug, quantity]) => ({ item_slug, quantity })),
    character: {
      name,
      race: species.name,
      class: cls.name,
      background: bg.name,
      level: 1,
      str_score: final.str,
      dex_score: final.dex,
      con_score: final.con,
      int_score: final.int,
      wis_score: final.wis,
      cha_score: final.cha,
      hit_dice: `1d${cls.hit_die}`,
      hit_points_max: hp,
      hit_points_current: hp,
      speed: species.speed.walk,
      saving_throw_proficiencies: [...cls.saving_throw_proficiencies],
      skill_proficiencies: skills,
      spellcasting_ability: cls.spellcasting?.ability ?? null,
      equipment: [goldGp > 0 ? `Gold: ${goldGp} gp` : '', (draft.extraEquipment ?? '').trim()].filter(Boolean).join('\n'),
      features_traits: [bg.origin_feat_slug ? `Origin feat: ${bg.origin_feat_slug}` : '', subclassLine(cls, refs.subclass)].filter(Boolean).join('\n'),
      alignment: (draft.alignment ?? '').trim() || null,
      personality_traits: (draft.personality?.traits ?? '').trim(),
      ideals: (draft.personality?.ideals ?? '').trim(),
      bonds: (draft.personality?.bonds ?? '').trim(),
      flaws: (draft.personality?.flaws ?? '').trim(),
    },
  };
}
