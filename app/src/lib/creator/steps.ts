import { validateBackgroundBonus, defaultPointBuy } from './abilities';
import {
  pickEquipment,
  validateScores,
  validateSkillChoices,
  type BackgroundRef,
  type ClassRef,
  type CreatorDraft,
  type SpeciesRef,
} from './build';

/**
 * The flow of the character creator: which steps exist, when one is locked, what is next, and
 * what to clear when an earlier choice changes. Pure: the screen only reflects this.
 */

export const CREATOR_STEPS = ['species', 'background', 'class', 'abilities', 'skills', 'equipment', 'name'] as const;
export type CreatorStep = (typeof CREATOR_STEPS)[number];
export type StepState = 'done' | 'current' | 'todo' | 'locked';

/** The compendium entries the draft points to, or null while that choice is not made. */
export type StepRefs = { cls: ClassRef | null; bg: BackgroundRef | null; species: SpeciesRef | null };

export function emptyDraft(): CreatorDraft {
  return {
    name: '',
    speciesSlug: null,
    backgroundSlug: null,
    classSlug: null,
    abilityMethod: 'point-buy',
    baseScores: defaultPointBuy(),
    rolledPool: [],
    bonusPlan: null,
    skillChoices: [],
    classEquipment: null,
    backgroundEquipment: null,
  };
}

/** Abilities need the background (its bonus), skills and equipment need class and background. */
export function isStepAvailable(step: CreatorStep, draft: CreatorDraft): boolean {
  switch (step) {
    case 'abilities':
      return draft.backgroundSlug !== null;
    case 'skills':
    case 'equipment':
      return draft.classSlug !== null && draft.backgroundSlug !== null;
    default:
      return true;
  }
}

export function isStepComplete(step: CreatorStep, draft: CreatorDraft, refs: StepRefs): boolean {
  const { cls, bg } = refs;
  switch (step) {
    case 'species':
      return draft.speciesSlug !== null;
    case 'background':
      return draft.backgroundSlug !== null;
    case 'class':
      return draft.classSlug !== null;
    case 'abilities':
      return (
        bg !== null &&
        draft.bonusPlan !== null &&
        validateScores(draft).ok &&
        validateBackgroundBonus(draft.bonusPlan, bg.ability_score_options).ok
      );
    case 'skills':
      return cls !== null && bg !== null && validateSkillChoices(draft.skillChoices, cls, bg).ok;
    case 'equipment': {
      if (cls === null || bg === null) return false;
      const classOk = cls.starting_equipment.length === 0 || pickEquipment(cls.starting_equipment, draft.classEquipment) !== null;
      const bgOk = (bg.starting_equipment?.length ?? 0) === 0 || pickEquipment(bg.starting_equipment, draft.backgroundEquipment) !== null;
      return classOk && bgOk;
    }
    case 'name':
      return draft.name.trim().length > 0;
  }
}

export function getStepStates(draft: CreatorDraft, refs: StepRefs, current: CreatorStep): Record<CreatorStep, StepState> {
  const out = {} as Record<CreatorStep, StepState>;
  for (const step of CREATOR_STEPS) {
    if (step === current) out[step] = 'current';
    else if (isStepComplete(step, draft, refs)) out[step] = 'done';
    else if (!isStepAvailable(step, draft)) out[step] = 'locked';
    else out[step] = 'todo';
  }
  return out;
}

/** The first step that can be done now and is not complete yet, or null when all are done. */
export function nextStep(draft: CreatorDraft, refs: StepRefs): CreatorStep | null {
  return CREATOR_STEPS.find((s) => isStepAvailable(s, draft) && !isStepComplete(s, draft, refs)) ?? null;
}

export function canFinish(draft: CreatorDraft, refs: StepRefs): boolean {
  return CREATOR_STEPS.every((s) => isStepComplete(s, draft, refs));
}

/**
 * Applies a change and clears whatever depended on the old choice: a new class drops the skills
 * and class equipment, a new background drops the bonus, skills and background equipment, and a
 * new scoring method restarts the scores. Values in `patch` always win. Returns a new draft.
 */
export function applyChoice(draft: CreatorDraft, patch: Partial<CreatorDraft>): CreatorDraft {
  const next: CreatorDraft = { ...draft };
  if (patch.classSlug !== undefined && patch.classSlug !== draft.classSlug) {
    next.skillChoices = [];
    next.classEquipment = null;
  }
  if (patch.backgroundSlug !== undefined && patch.backgroundSlug !== draft.backgroundSlug) {
    next.bonusPlan = null;
    next.skillChoices = [];
    next.backgroundEquipment = null;
  }
  if (patch.abilityMethod !== undefined && patch.abilityMethod !== draft.abilityMethod) {
    next.baseScores = patch.abilityMethod === 'point-buy' ? defaultPointBuy() : {};
    next.rolledPool = [];
  }
  return { ...next, ...patch };
}
