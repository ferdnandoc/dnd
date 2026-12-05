import { parseMonsterAction, type ParsedAction } from '@/lib/monsterActions';
import { suggestSpellRolls, type RollConfig } from '@/lib/spells';

export const AUTOMATION_CATEGORIES = [
  'automated',
  'automated_no_damage',
  'multiattack',
  'healing_or_temp_hp',
  'other_with_dice',
  'no_dice',
] as const;
export type AutomationCategory = (typeof AUTOMATION_CATEGORIES)[number];

export const ACTION_GROUPS = ['actions', 'bonus_actions', 'reactions', 'legendary_actions'] as const;
export type ActionGroup = (typeof ACTION_GROUPS)[number];

const DICE_IN_TEXT = /\d+d\d+/i;
const HEALING_TEXT =
  /temporary hit points|regains? (?:\w+\s+){0,6}hit points|hit points? (?:equal|regain)|regains? (?:\d+|a number|up to)|restores? (?:\w+\s+){0,6}hit points|heals?\b/i;

export function hasDiceInText(text: string): boolean {
  return DICE_IN_TEXT.test(text);
}

export function isHealingText(text: string): boolean {
  return HEALING_TEXT.test(text);
}

function classifyText(text: string): AutomationCategory {
  if (isHealingText(text)) return 'healing_or_temp_hp';
  if (hasDiceInText(text)) return 'other_with_dice';
  return 'no_dice';
}

export function classifyParsedAction(name: string, desc: string, parsed: ParsedAction): AutomationCategory {
  if (/^multiattack\b/i.test(name.trim())) return 'multiattack';
  if (parsed.kind === 'attack' || parsed.kind === 'save') {
    return parsed.damage.length > 0 ? 'automated' : 'automated_no_damage';
  }
  return classifyText(desc);
}

/** Returns null when the raw value is not a well-formed action (no name or desc). */
export function classifyMonsterAction(raw: unknown): AutomationCategory | null {
  const action = parseMonsterAction(raw);
  return action ? classifyParsedAction(action.name, action.desc, action.parsed) : null;
}

export function classifySpellRolls(spell: { description: string | null }, rolls: RollConfig): AutomationCategory {
  if (rolls.attack === true || rolls.save !== undefined) {
    return rolls.damage_dice ? 'automated' : 'automated_no_damage';
  }
  // Damage suggested without an attack or save (automatic damage) still rolls.
  if (rolls.damage_dice) return 'automated';
  return classifyText(spell.description ?? '');
}

export function classifySpell(spell: { description: string | null; higher_levels: string | null }): AutomationCategory {
  return classifySpellRolls(spell, suggestSpellRolls(spell));
}

/** True for spells whose text mentions dice but that end up with no suggested damage dice. */
export function spellHasUnsuggestedDice(spell: { description: string | null; higher_levels: string | null }): boolean {
  return hasDiceInText(spell.description ?? '') && !suggestSpellRolls(spell).damage_dice;
}

export type CategoryCounts = Record<AutomationCategory, number>;

export function countCategories(categories: readonly AutomationCategory[]): CategoryCounts {
  const counts = Object.fromEntries(AUTOMATION_CATEGORIES.map((c) => [c, 0])) as CategoryCounts;
  for (const c of categories) counts[c] += 1;
  return counts;
}
