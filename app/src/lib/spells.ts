import { ABILITIES, type AbilityKey } from '@/lib/dnd';
import { castHealDice, parseHealFields, suggestHealing, validateHealFields, type HealFields } from '@/lib/healing';
import { parseProjectileConfig, suggestProjectiles, validateProjectileConfig, type ProjectileConfig } from '@/lib/projectileConfig';
import { DICE_LIMITS, formatTerms, parseDiceExpression, type DiceTerm, type Term } from '@/lib/dice';

export type RollConfig = {
  attack?: boolean;
  save?: AbilityKey;
  damage_dice?: string;
  damage_type?: string;
  per_slot_dice?: string;
  confirmed?: boolean;
  /** Darts, rays or beams: one card per projectile (see projectiles.ts). */
  projectiles?: ProjectileConfig;
} & HealFields;

const MAX_DAMAGE_TYPE = 30;

const ABILITY_BY_NAME: Record<string, AbilityKey> = {
  strength: 'str',
  dexterity: 'dex',
  constitution: 'con',
  intelligence: 'int',
  wisdom: 'wis',
  charisma: 'cha',
};

const DAMAGE_TYPES = [
  'acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic',
  'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder',
];

const SAVE_PATTERN = /\b(strength|dexterity|constitution|intelligence|wisdom|charisma)\s+saving throw/i;
const DAMAGE_PATTERN = /\b(\d+d\d+(?:\s*[+-]\s*\d+)?)\s+([a-z]+)\s+damage\b/i;
// Fallbacks, tried only when DAMAGE_PATTERN finds nothing. "Force damage equal to 4d12 plus your
// spellcasting ability modifier" (the modifier is not suggested, the player adds it when confirming).
const DAMAGE_EQUAL_PATTERN = new RegExp(
  `\\b(${DAMAGE_TYPES.join('|')})\\s+damage equal to (\\d+d\\d+(?:\\s*[+-]\\s*\\d+)?)`,
  'i',
);
// "3d8 damage of the chosen type": the dice are certain, the type is the caster's choice, so it stays empty.
const DAMAGE_CHOSEN_PATTERN =
  /\b(\d+d\d+(?:\s*[+-]\s*\d+)?)\s+damage of (?:the chosen type|the spirit's type|a type you choose)/i;
const PER_SLOT_PATTERN = /increases by (\d+d\d+) for (?:each|every) (?:spell )?slot level above/i;

// Same criterion as damageTerms in sheetRolls: parses, no label, at least one dice term.
function parseDamage(expression: string): Term[] | null {
  const parsed = parseDiceExpression(expression);
  if (!parsed.ok || parsed.label !== '' || !parsed.terms.some((t) => t.type === 'dice')) return null;
  return parsed.terms;
}

function parsePerSlot(expression: string): DiceTerm[] | null {
  const terms = parseDamage(expression);
  if (!terms) return null;
  const dice: DiceTerm[] = [];
  for (const term of terms) {
    if (term.type !== 'dice' || term.sign !== 1) return null;
    dice.push(term);
  }
  return dice;
}

export function parseRollConfig(raw: unknown): RollConfig {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const input = raw as Record<string, unknown>;
  const cfg: RollConfig = {};
  if (typeof input.attack === 'boolean') cfg.attack = input.attack;
  if (typeof input.save === 'string' && ABILITIES.some((a) => a.key === input.save)) {
    cfg.save = input.save as AbilityKey;
  }
  if (typeof input.damage_dice === 'string') cfg.damage_dice = input.damage_dice;
  if (typeof input.damage_type === 'string') cfg.damage_type = input.damage_type;
  if (typeof input.per_slot_dice === 'string') cfg.per_slot_dice = input.per_slot_dice;
  if (typeof input.confirmed === 'boolean') cfg.confirmed = input.confirmed;
  Object.assign(cfg, parseHealFields(input));
  const projectiles = parseProjectileConfig(input.projectiles);
  if (projectiles) cfg.projectiles = projectiles;
  return cfg;
}

export function validateRollConfig(cfg: RollConfig): string | null {
  if (cfg.damage_dice && !parseDamage(cfg.damage_dice)) {
    return 'Damage must be a dice expression like 1d8.';
  }
  if (cfg.per_slot_dice && !parsePerSlot(cfg.per_slot_dice)) {
    return 'Extra dice per level must be a dice expression like 1d6.';
  }
  if (cfg.damage_type && cfg.damage_type.length > MAX_DAMAGE_TYPE) {
    return `Damage type is too long (max ${MAX_DAMAGE_TYPE} characters).`;
  }
  if (cfg.projectiles) {
    const bad = validateProjectileConfig(cfg.projectiles);
    if (bad) return bad;
    if (cfg.save) return 'A spell with projectiles cannot also be a saving throw spell.';
    if (!(cfg.projectiles.dice ?? cfg.damage_dice)) return 'Projectiles need damage dice.';
  }
  return validateHealFields(cfg);
}

export function suggestSpellRolls(spell: { description: string | null; higher_levels: string | null }): RollConfig {
  const cfg: RollConfig = {};
  const description = spell.description ?? '';
  const higher = spell.higher_levels ?? '';

  if (/spell attack/i.test(description)) cfg.attack = true;

  const save = SAVE_PATTERN.exec(description);
  if (save) cfg.save = ABILITY_BY_NAME[save[1].toLowerCase()];

  const damage = DAMAGE_PATTERN.exec(description);
  let found: { dice: string; type?: string } | null = null;
  if (damage && DAMAGE_TYPES.includes(damage[2].toLowerCase())) {
    found = { dice: damage[1], type: damage[2].toLowerCase() };
  } else {
    const equal = DAMAGE_EQUAL_PATTERN.exec(description);
    // The chosen-type form also describes riders (Elemental Weapon), so it needs an attack or a save to hang on.
    const chosen = equal || !(cfg.attack || cfg.save) ? null : DAMAGE_CHOSEN_PATTERN.exec(description);
    if (equal) found = { dice: equal[2], type: equal[1].toLowerCase() };
    else if (chosen) found = { dice: chosen[1] };
  }
  if (found) {
    cfg.damage_dice = found.dice.replace(/\s+/g, '');
    if (found.type) cfg.damage_type = found.type;
    const perSlot = PER_SLOT_PATTERN.exec(higher);
    if (perSlot) cfg.per_slot_dice = perSlot[1];
    const projectiles = suggestProjectiles(description, higher);
    if (projectiles) {
      // Slots add projectiles, not dice: per_slot_dice would scale every one of them.
      cfg.projectiles = projectiles;
      delete cfg.per_slot_dice;
    }
  }
  Object.assign(cfg, suggestHealing(spell));
  return cfg;
}

/** Dice to roll for the healing of one casting (casting modifier included), null when none. */
export function castHealing(cfg: RollConfig, spellLevel: number, slotLevel: number, modifier: number): string | null {
  return castHealDice(cfg, spellLevel, slotLevel, modifier);
}

export function castDamageDice(cfg: RollConfig, spellLevel: number, slotLevel: number): string | null {
  if (!cfg.damage_dice) return null;
  const base = parseDamage(cfg.damage_dice);
  if (!base) return null;
  const extra = Math.max(0, slotLevel - spellLevel);
  const perSlot = cfg.per_slot_dice ? parsePerSlot(cfg.per_slot_dice) : null;
  if (!perSlot || extra === 0) return formatTerms(base);

  const terms: Term[] = base.map((t) => ({ ...t }));
  for (const add of perSlot) {
    const count = add.count * extra;
    const same = terms.find((t): t is DiceTerm => t.type === 'dice' && t.sides === add.sides && t.sign === 1 && !t.keep);
    if (same) {
      same.count += count;
      continue;
    }
    let lastDice = -1;
    terms.forEach((t, i) => {
      if (t.type === 'dice') lastDice = i;
    });
    terms.splice(lastDice + 1, 0, { type: 'dice', sign: 1, count, sides: add.sides, keep: null });
  }
  const tooMany = terms.some((t) => t.type === 'dice' && t.count > DICE_LIMITS.maxDicePerTerm);
  return formatTerms(tooMany || terms.length > DICE_LIMITS.maxTerms ? base : terms);
}
