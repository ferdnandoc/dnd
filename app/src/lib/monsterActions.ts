import type { AbilityKey } from '@/lib/dnd';
import { damageTerms, fixedDamageValue } from '@/lib/sheetRolls';
import { cleanActionText } from '@/lib/monsterActionText';

export type DamagePart = { dice: string; type: string; conditional: boolean };
export type ParsedAction =
  | { kind: 'attack'; toHit: number; damage: DamagePart[]; source: 'fields' | 'text' | 'override' }
  | { kind: 'save'; ability: AbilityKey; dc: number; damage: DamagePart[]; halfOnSuccess: boolean; source: 'fields' | 'text' | 'override' }
  | { kind: 'other' };
export type MonsterAction = { name: string; desc: string; parsed: ParsedAction };

const ABILITY_KEYS: readonly AbilityKey[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const ABILITY_NAMES = 'strength|dexterity|constitution|intelligence|wisdom|charisma';

const ATTACK_NEW = /\b(?:melee|ranged|melee or ranged)(?: spell| weapon)? attack roll:\s*([+-]\d+)/i;
const ATTACK_OLD = /([+-]\d+)\s+to hit\b(?!\s+with spell attacks)/i;
const SAVE_NEW = new RegExp(`(?<![a-z])(${ABILITY_NAMES}) saving throw:[\\s_*]*dc\\s*(\\d+)`, 'i');
const SAVE_OLD = new RegExp(`\\bdc\\s*(\\d+)\\s+(${ABILITY_NAMES}) saving throw`, 'i');
const DAMAGE = /(?:\d+\s*\()?\s*(\d+d\d+(?:\s*[+-]\s*\d+)?)\s*\)?\s+([a-z]+)\s+damage/gi;
// A fixed amount with no dice: "Hit: 1 piercing damage." Numbers that belong to a dice match are skipped.
const FIXED = /(?<![\d(+\-d]\s?)\b(\d{1,3})\s+([a-z]+)\s+damage/gi;
const HALF = /success:\s*half damage|half as much damage/i; // "{@actSaveSuccess} Half damage." reads "Success: Half damage." after cleaning

function abilityFromName(name: string): AbilityKey | null {
  const key = name.slice(0, 3).toLowerCase();
  return ABILITY_KEYS.find((k) => k === key) ?? null;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function validDice(dice: string): string | null {
  const clean = dice.replace(/\s+/g, '');
  if (clean !== '' && fixedDamageValue(clean) !== null) return clean;
  return clean !== '' && damageTerms(clean, 0) !== null ? clean : null;
}

function fieldDamage(raw: unknown): DamagePart[] {
  if (!Array.isArray(raw)) return [];
  const parts: DamagePart[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item.dice !== 'string' || typeof item.type !== 'string') continue;
    const dice = validDice(item.dice);
    if (dice === null) continue;
    parts.push({ dice, type: item.type.trim().toLowerCase(), conditional: item.conditional === true });
  }
  return parts;
}

function fromFields(r: Record<string, unknown>): ParsedAction | null {
  if (r.kind === 'attack' && Number.isInteger(r.attack_bonus)) {
    return { kind: 'attack', toHit: r.attack_bonus as number, damage: fieldDamage(r.damage), source: 'fields' };
  }
  if (
    r.kind === 'save' &&
    typeof r.save_ability === 'string' &&
    ABILITY_KEYS.includes(r.save_ability as AbilityKey) &&
    Number.isInteger(r.save_dc)
  ) {
    return {
      kind: 'save',
      ability: r.save_ability as AbilityKey,
      dc: r.save_dc as number,
      damage: fieldDamage(r.damage),
      halfOnSuccess: r.on_success === 'half',
      source: 'fields',
    };
  }
  return null;
}

function textDamage(desc: string): DamagePart[] {
  const diceMatches = [...desc.matchAll(DAMAGE)];
  const spans = diceMatches.map((m) => [m.index ?? 0, (m.index ?? 0) + m[0].length] as const);
  const fixedMatches = [...desc.matchAll(FIXED)].filter((m) => {
    const at = m.index ?? 0;
    return !spans.some(([a, b]) => at >= a && at < b);
  });
  const matches = [...diceMatches, ...fixedMatches].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const parts: DamagePart[] = [];
  matches.forEach((m, i) => {
    const dice = validDice(m[1]);
    if (dice === null) return;
    const start = (m.index ?? 0) + m[0].length;
    const nextMatch = i + 1 < matches.length ? (matches[i + 1].index ?? desc.length) : desc.length;
    const dot = desc.indexOf('.', start);
    const end = Math.min(nextMatch, dot === -1 ? desc.length : dot);
    parts.push({ dice, type: m[2].toLowerCase(), conditional: desc.slice(start, end).toLowerCase().includes(' if ') });
  });
  return parts;
}

function fromText(raw: string): ParsedAction {
  const desc = cleanActionText(raw);
  const attack = ATTACK_NEW.exec(desc) ?? ATTACK_OLD.exec(desc);
  if (attack) return { kind: 'attack', toHit: Number(attack[1]), damage: textDamage(desc), source: 'text' };

  const saveNew = SAVE_NEW.exec(desc);
  const saveOld = saveNew ? null : SAVE_OLD.exec(desc);
  const ability = abilityFromName(saveNew ? saveNew[1] : saveOld ? saveOld[2] : '');
  const dc = saveNew ? Number(saveNew[2]) : saveOld ? Number(saveOld[1]) : NaN;
  if (ability && Number.isInteger(dc)) {
    return { kind: 'save', ability, dc, damage: textDamage(desc), halfOnSuccess: HALF.test(desc), source: 'text' };
  }
  return { kind: 'other' };
}

export function parseMonsterAction(raw: unknown): MonsterAction | null {
  if (!isRecord(raw) || typeof raw.name !== 'string' || typeof raw.desc !== 'string') return null;
  return { name: raw.name, desc: raw.desc, parsed: fromFields(raw) ?? fromText(raw.desc) };
}

export function parseMonsterActions(raw: unknown): MonsterAction[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    const a = parseMonsterAction(item);
    return a ? [a] : [];
  });
}
