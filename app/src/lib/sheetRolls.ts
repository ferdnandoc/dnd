import { DICE_LIMITS, parseDiceExpression, type Term } from '@/lib/dice';

export type RollMode = 'normal' | 'advantage' | 'disadvantage';

const MAX_LABEL_NAME = 60;

function constantTerm(bonus: number): Term[] {
  return bonus === 0 ? [] : [{ type: 'const', sign: bonus < 0 ? -1 : 1, value: Math.abs(bonus) }];
}

export function d20Terms(modifier: number, mode: RollMode): Term[] {
  const die: Term =
    mode === 'normal'
      ? { type: 'dice', sign: 1, count: 1, sides: 20, keep: null }
      : { type: 'dice', sign: 1, count: 2, sides: 20, keep: { mode: mode === 'advantage' ? 'h' : 'l', n: 1 } };
  return [die, ...constantTerm(modifier)];
}

export function damageTerms(damageDice: string, bonus: number): Term[] | null {
  if (damageDice === '') return null;
  const parsed = parseDiceExpression(damageDice);
  if (!parsed.ok || parsed.label !== '' || !parsed.terms.some((t) => t.type === 'dice')) return null;
  const terms = [...parsed.terms, ...constantTerm(bonus)];
  return terms.length > DICE_LIMITS.maxTerms ? null : terms;
}

export function rollLabel(characterName: string, what: string): string {
  const name = characterName.trim().slice(0, MAX_LABEL_NAME);
  return `${name === '' ? 'Character' : name}: ${what}`;
}

export function modeFromClick(event: { shiftKey: boolean; altKey: boolean }, selected: RollMode): RollMode {
  if (event.shiftKey && !event.altKey) return 'advantage';
  if (event.altKey && !event.shiftKey) return 'disadvantage';
  return selected;
}
