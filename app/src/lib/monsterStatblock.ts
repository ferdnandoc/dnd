import { ABILITIES, abilityModifier, formatModifier, SKILLS, type AbilityKey } from '@/lib/dnd';
import { damageTerms } from '@/lib/sheetRolls';
import type { DamagePart } from '@/lib/monsterActions';

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Doubles the number of dice of every term and keeps the modifiers: 1d6+2 becomes 2d6+2. */
export function critDice(dice: string): string | null {
  const doubled = dice.replace(/(\d+)d(\d+)/gi, (_, n: string, s: string) => `${Number(n) * 2}d${s}`);
  return damageTerms(doubled, 0) !== null ? doubled : null;
}

export function damageButtonText(part: DamagePart): string {
  return `${part.conditional ? '+ ' : ''}Damage ${part.dice} ${part.type}`;
}

export function critButtonText(part: DamagePart): string | null {
  const dice = critDice(part.dice);
  return dice === null ? null : `${part.conditional ? '+ ' : ''}Crit ${dice} ${part.type}`;
}

export function damageRollLabel(action: string, type: string, crit: boolean): string {
  return `${action} ${crit ? 'crit ' : ''}damage (${type})`;
}

export function saveText(ability: AbilityKey, dc: number, halfOnSuccess: boolean): string {
  const abbr = ABILITIES.find((a) => a.key === ability)?.label.slice(0, 3) ?? ability;
  return `DC ${dc} ${abbr} save${halfOnSuccess ? ' (half on success)' : ''}`;
}

export function speedText(speed: unknown): string {
  if (!isRecord(speed)) return '';
  return Object.entries(speed)
    .filter(([, v]) => typeof v === 'number')
    .map(([k, v]) => `${k} ${v} ft.`)
    .join(', ');
}

export function sensesText(senses: unknown): string {
  if (!isRecord(senses)) return '';
  const entries = Object.entries(senses).filter(([, v]) => typeof v === 'number') as [string, number][];
  return entries
    .map(([k, v]) => (k === 'passive_perception' ? `passive Perception ${v}` : `${k} ${v} ft.`))
    .join(', ');
}

export function savesText(saves: unknown): string {
  if (!isRecord(saves)) return '';
  return ABILITIES.filter((a) => typeof saves[a.key] === 'number')
    .map((a) => `${a.label.slice(0, 3)} ${formatModifier(saves[a.key] as number)}`)
    .join(', ');
}

export function skillsText(skills: unknown): string {
  if (!isRecord(skills)) return '';
  return Object.entries(skills)
    .filter(([, v]) => typeof v === 'number')
    .map(([k, v]) => `${SKILLS.find((s) => s.key === k)?.label ?? k} ${formatModifier(v as number)}`)
    .join(', ');
}

export function abilityLine(score: number | null): string {
  return score === null ? '-' : `${score} (${formatModifier(abilityModifier(score))})`;
}
