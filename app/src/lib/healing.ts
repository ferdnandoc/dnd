// Pure rules for healing and temporary hit points: reading them from spell and monster action text,
// scaling them by spell slot, and applying them to a hit point state (the same rules the database
// function combat_heal_combatant enforces). No I/O and no authority: the server decides.
import { DICE_LIMITS, formatTerms, parseDiceExpression, type DiceTerm, type Term } from '@/lib/dice';

export type HealKind = 'hp' | 'temp';

/** The heal part of a spell roll config. Stored inside spells.ts RollConfig. */
export type HealFields = {
  /** Dice the spell heals, without the casting modifier: "2d8", "4d8+15". */
  heal_dice?: string;
  /** True when the dice give temporary hit points instead of healing. */
  heal_temp?: boolean;
  /** True when the casting ability modifier is added ("plus your spellcasting ability modifier"). */
  heal_add_modifier?: boolean;
  /** Added for each slot level above the spell level: dice ("2d8") or a flat number ("5"). */
  heal_per_slot?: string;
  /** How many creatures one casting can heal (mass spells). */
  heal_targets?: number;
};

export type HealEffect = {
  kind: HealKind;
  dice: string;
  /** Monster actions: the text says the creature itself regains the hit points. */
  selfOnly: boolean;
  /** The text puts a condition before the healing ("If ... regains"). The GM judges it. */
  conditional: boolean;
};

const MAX_HEAL_TARGETS = 20;
const MAX_FLAT_PER_SLOT = 1000;

const DICE = String.raw`\d+d\d+(?:\s*[+-]\s*\d+)?`;
// "regains 4d8 + 15 Hit Points", "regain 2d8 Hit Points"
const SPELL_REGAIN = new RegExp(String.raw`\b(?:regains?|restores?)\s+(${DICE})\s+(temporary\s+)?hit\s+points\b`, 'i');
// "regains a number of Hit Points equal to 2d8 plus your spellcasting ability modifier"
const SPELL_EQUAL = new RegExp(String.raw`\bregains?\s+(?:a\s+number\s+of\s+)?hit\s+points\s+equal\s+to\s+(${DICE})`, 'i');
// "You gain 2d4 + 4 Temporary Hit Points"
const SPELL_TEMP = new RegExp(String.raw`\bgains?\s+(${DICE})\s+temporary\s+hit\s+points\b`, 'i');
const MODIFIER = /^\s*(?:,|\.)?\s*(?:plus|\+)\s+your\s+spellcasting(?:\s+ability)?\s+modifier/i;
const PER_SLOT_DICE = /(?:increases?\s+by|heals?\s+an\s+additional)\s+(\d+d\d+|\d+)\s+for\s+each\s+(?:spell\s+)?slot\s+level\s+above/i;
const PER_SLOT_ADDITIONAL = /(\d+d\d+|\d+)\s+additional\s+(?:temporary\s+)?hit\s+points\s+for\s+each\s+(?:spell\s+)?slot\s+level\s+above/i;
const NUMBER_WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const UP_TO = /\bup\s+to\s+(\w+)\s+creatures\b/i;

function cleanDice(raw: string): string {
  return raw.replace(/\s+/g, '');
}

/** Dice that parse, carry at least one dice term and no label. */
function parseHealDice(expression: string): Term[] | null {
  const parsed = parseDiceExpression(expression);
  if (!parsed.ok || parsed.label !== '' || !parsed.terms.some((t) => t.type === 'dice')) return null;
  return parsed.terms;
}

/** A per slot amount: a plain number, or dice with positive terms only. */
function parsePerSlot(expression: string): { dice: DiceTerm[] } | { flat: number } | null {
  if (/^\d+$/.test(expression)) {
    const flat = Number(expression);
    return flat >= 1 && flat <= MAX_FLAT_PER_SLOT ? { flat } : null;
  }
  const terms = parseHealDice(expression);
  if (!terms) return null;
  const dice: DiceTerm[] = [];
  for (const term of terms) {
    if (term.type !== 'dice' || term.sign !== 1) return null;
    dice.push(term);
  }
  return { dice };
}

// Reading ----------------------------------------------------------------------------------------

/**
 * Healing or temporary hit points of a spell, read from its text. Returns {} when the spell heals
 * nothing in dice (Heal restores a fixed 70, Heroes' Feast raises the maximum: both are left out
 * on purpose, a wrong guess would put the wrong number on the table).
 */
export function suggestHealing(spell: { description: string | null; higher_levels: string | null }): HealFields {
  const description = (spell.description ?? '').replace(/\s+/g, ' ');
  const higher = spell.higher_levels ?? '';

  let match = SPELL_TEMP.exec(description);
  let temp = match !== null;
  if (!match) match = SPELL_REGAIN.exec(description);
  if (!match) match = SPELL_EQUAL.exec(description);
  if (!match) return {};
  if (!temp) temp = /temporary/i.test(match[2] ?? '');

  const dice = cleanDice(match[1]);
  if (!parseHealDice(dice)) return {};
  const fields: HealFields = { heal_dice: dice };
  if (temp) fields.heal_temp = true;

  const after = description.slice((match.index ?? 0) + match[0].length);
  if (MODIFIER.test(after)) fields.heal_add_modifier = true;

  if (!/damage/i.test(higher)) {
    const perSlot = PER_SLOT_DICE.exec(higher) ?? PER_SLOT_ADDITIONAL.exec(higher);
    if (perSlot && parsePerSlot(perSlot[1])) fields.heal_per_slot = perSlot[1];
  }

  const upTo = UP_TO.exec(description);
  if (upTo) {
    const n = /^\d+$/.test(upTo[1]) ? Number(upTo[1]) : NUMBER_WORDS[upTo[1].toLowerCase()];
    if (n && n >= 2 && n <= MAX_HEAL_TARGETS) fields.heal_targets = n;
  }
  return fields;
}

// "regains 5 (1d10) Hit Points", "gains 16 (2d10 + 5) Temporary Hit Points". The average is dropped.
const MONSTER_HEAL = new RegExp(
  String.raw`\b(regains?|gains?)\s+(?:\d+\s*\(\s*(${DICE})\s*\)|(${DICE}))\s+(temporary\s+)?hit\s+points\b`,
  'i',
);

/** Healing or temporary hit points in the text of a monster action (cleaned text). */
export function parseMonsterHealing(text: string): HealEffect | null {
  const flat = text.replace(/\s+/g, ' ');
  const match = MONSTER_HEAL.exec(flat);
  if (!match) return null;
  const verb = match[1].toLowerCase();
  const temp = !!match[4];
  // "gains ... Hit Points" without "Temporary" is not healing (it is the maximum or a feature).
  if (verb.startsWith('gain') && !temp) return null;
  const dice = cleanDice(match[2] ?? match[3]);
  if (!parseHealDice(dice)) return null;
  const sentenceStart = flat.lastIndexOf('.', match.index ?? 0) + 1;
  const before = flat.slice(sentenceStart, match.index ?? 0);
  const conditional = /\bif\b|\bfailure\b|\bsuccess\b/i.test(flat.slice(Math.max(0, sentenceStart - 12), match.index ?? 0));
  return {
    kind: temp ? 'temp' : 'hp',
    dice,
    selfOnly: !temp && !/\btarget\b|\bcreature\b|\bone of\b/i.test(before.slice(-30)),
    conditional,
  };
}

// Config ------------------------------------------------------------------------------------------

export function parseHealFields(input: Record<string, unknown>): HealFields {
  const fields: HealFields = {};
  if (typeof input.heal_dice === 'string') fields.heal_dice = input.heal_dice;
  if (typeof input.heal_temp === 'boolean') fields.heal_temp = input.heal_temp;
  if (typeof input.heal_add_modifier === 'boolean') fields.heal_add_modifier = input.heal_add_modifier;
  if (typeof input.heal_per_slot === 'string') fields.heal_per_slot = input.heal_per_slot;
  if (typeof input.heal_targets === 'number' && Number.isInteger(input.heal_targets)) fields.heal_targets = input.heal_targets;
  return fields;
}

export function validateHealFields(cfg: HealFields): string | null {
  if (cfg.heal_dice !== undefined && !parseHealDice(cfg.heal_dice)) {
    return 'Healing must be a dice expression like 2d8.';
  }
  if (cfg.heal_per_slot !== undefined && !parsePerSlot(cfg.heal_per_slot)) {
    return 'Extra healing per level must be dice like 1d8 or a number like 5.';
  }
  if (cfg.heal_targets !== undefined && (cfg.heal_targets < 1 || cfg.heal_targets > MAX_HEAL_TARGETS)) {
    return `Healing targets must be between 1 and ${MAX_HEAL_TARGETS}.`;
  }
  return null;
}

/**
 * The dice to roll for one casting: base, plus the per slot amount for each level above the spell,
 * plus the casting modifier when the spell adds it. Constants are folded into one term.
 * Null when the config heals nothing or does not validate.
 */
export function castHealDice(cfg: HealFields, spellLevel: number, slotLevel: number, modifier: number): string | null {
  if (!cfg.heal_dice || validateHealFields(cfg)) return null;
  const base = parseHealDice(cfg.heal_dice);
  if (!base) return null;
  const extra = Math.max(0, slotLevel - spellLevel);
  const perSlot = cfg.heal_per_slot ? parsePerSlot(cfg.heal_per_slot) : null;

  const dice: DiceTerm[] = [];
  let constant = 0;
  for (const t of base) {
    if (t.type === 'const') constant += t.sign * t.value;
    else dice.push({ ...t });
  }
  if (perSlot && extra > 0) {
    if ('flat' in perSlot) constant += perSlot.flat * extra;
    else {
      for (const add of perSlot.dice) {
        const same = dice.find((t) => t.sides === add.sides && t.sign === 1 && !t.keep);
        if (same) same.count += add.count * extra;
        else dice.push({ ...add, count: add.count * extra });
      }
    }
  }
  if (cfg.heal_add_modifier) constant += modifier;
  if (dice.some((t) => t.count > DICE_LIMITS.maxDicePerTerm)) return cfg.heal_dice;
  const terms: Term[] = [...dice];
  if (constant !== 0) terms.push({ type: 'const', sign: constant < 0 ? -1 : 1, value: Math.abs(constant) });
  return formatTerms(terms);
}

// Applying ----------------------------------------------------------------------------------------

export type HpState = { hp: number; max: number; temp: number };

export type HealOutcome = {
  hp: number;
  temp: number;
  /** Hit points actually regained (never more than the room under the maximum). */
  healed: number;
  /** Temporary hit points that were added to the pool. */
  tempGained: number;
  /** 'dead': ordinary healing does not revive a creature that is dead. Nothing changes. */
  blocked: 'dead' | null;
  /** The creature was at 0 and is up again; its death saves are cleared. */
  revived: boolean;
};

/**
 * The rules of combat_heal_combatant, for previews and tests:
 * - healing never goes past the maximum, and never lowers a creature already above it;
 * - temporary hit points do not add up: the pool becomes the larger of the old and the new one;
 * - a dead creature (monster at 0, character with three failed death saves) is not revived unless
 *   the caller says so (Revivify and the like); healing a creature that is only down brings it back;
 * - going from 0 to more than 0 clears the death saves.
 */
export function applyHeal(
  state: HpState,
  amount: number,
  kind: HealKind,
  opts: { dead?: boolean; revive?: boolean } = {},
): HealOutcome {
  const amt = Math.max(0, Math.trunc(amount));
  if (opts.dead && !opts.revive) {
    return { hp: state.hp, temp: state.temp, healed: 0, tempGained: 0, blocked: 'dead', revived: false };
  }
  if (kind === 'temp') {
    const temp = Math.max(state.temp, amt);
    return { hp: state.hp, temp, healed: 0, tempGained: temp - state.temp, blocked: null, revived: false };
  }
  const hp = Math.max(state.hp, Math.min(state.hp + amt, state.max));
  return { hp, temp: state.temp, healed: hp - state.hp, tempGained: 0, blocked: null, revived: state.hp === 0 && hp > 0 };
}

/** One line for the confirmation, without the hit points of anyone the reader may not see. */
export function healSummary(label: string, amount: number, kind: HealKind): string {
  return kind === 'temp' ? `${label} gains ${amount} temporary hit points` : `${label} regains ${amount} hit points`;
}
