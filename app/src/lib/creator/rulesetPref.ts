import { RULESETS, type Ruleset } from '@/lib/compendium/kinds';

export type RulesetChoice = 'all' | Ruleset;

export const RULESET_PREF_KEY = 'creator:ruleset';

/** Reads a stored ruleset choice. Anything unknown, or a ruleset with nothing to pick, is "all". */
export function parseRulesetPref(raw: string | null | undefined, available: readonly Ruleset[]): RulesetChoice {
  if (!raw) return 'all';
  const found = RULESETS.find((r) => r === raw);
  return found && available.includes(found) ? found : 'all';
}
