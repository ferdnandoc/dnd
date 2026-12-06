// Recurring spell damage (damage at the start or end of a turn, or when entering an area): reading
// the spell text, planning what is due, and building the row the game master saves. Pure: no I/O and
// no authority. The server rolls the dice and the game master confirms every point of damage.
//
// The parser is deliberately strict. When the text does not tie a turn trigger to one damage roll
// with certainty it refuses and says why; the game master then enters the effect by hand.
import { castDamageDice } from '@/lib/spells';
import { formatTerms, parseDiceExpression, type Term } from '@/lib/dice';
import { damageTerms } from '@/lib/sheetRolls';
import type { AbilityKey } from '@/lib/dnd';
import type { Json } from '@/lib/database.types';

/** 'enter' has no turn: the game master triggers it by hand when a creature moves into the area. */
export type RecurringTrigger = 'start' | 'end' | 'enter';
/** Whose turn fires the effect: the creature that suffers it, or the caster (Heat Metal). */
export type TurnOwner = 'target' | 'source';

export const MAX_EFFECT_ROUNDS = 600;

export type RecurringSave = { ability: AbilityKey; halfOnSave: boolean; ends: boolean };

export type RecurringProposal = {
  trigger: RecurringTrigger;
  turnOwner: TurnOwner;
  dice: string;
  /** The type read from the text (the first option when the text lets the caster choose). */
  damageType: string;
  typeOptions: string[];
  save: RecurringSave | null;
  /** How many times it can fire (1 for "at the end of its next turn"), null until the duration ends. */
  uses: number | null;
  perSlot: { dice: string; above: number } | null;
  /** The sentence the proposal came from, shown to the game master to check. */
  evidence: string;
};

export type RecurringParse =
  | { status: 'none' }
  | { status: 'refused'; reason: string }
  | { status: 'ok'; proposals: RecurringProposal[]; durationRounds: number | null; warnings: string[] };

const DAMAGE_TYPES = [
  'acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic',
  'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder',
];
const ABILITY_BY_NAME: Record<string, AbilityKey> = {
  strength: 'str',
  dexterity: 'dex',
  constitution: 'con',
  intelligence: 'int',
  wisdom: 'wis',
  charisma: 'cha',
};

const SUFFERER = "(?:its|their|his|her|the creature's|that creature's|a creature's|the target's)";
const START = new RegExp(`\\b(?:starts? (?:its|their|his|her) turn|at the start of (?:each of )?${SUFFERER} (?:next |later )?turns?)\\b`, 'i');
const END = new RegExp(`\\b(?:ends? (?:its|it|their|his|her) turn|at the end of (?:each of )?${SUFFERER} (?:next |later )?turns?)\\b`, 'i');
const ENTER = /\b(?:enters?|moves? into)\b[^.]{0,60}?\b(?:area|cube|wall|sphere|cylinder|emanation|space|bonfire|fog|cloud)\b/i;
const NEXT_TURN = /\bat the end of its next turn\b/i;
const SOURCE_TURN = /\b(?:on|at the start of) each of your (?:later |subsequent )?turns\b/i;
const DAMAGE = /(\d+d\d+(?:\s*[+-]\s*\d+)?)\s+([A-Za-z]+)\s+damage/gi;
const SAVE_ABILITY = /\b(strength|dexterity|constitution|intelligence|wisdom|charisma)\s+saving throw/i;
const SAVE_REF = /\b(?:this|that|the same|the) (?:saving throw|save)\b/i;
const DAMAGE_REF = /\b(?:this|that|the same) damage\b|\bsame damage\b/i;
const HALF = /half as much|half the damage|half damage|takes half|take half/i;
const SAVE_ENDS_A = /\brepeat(?:s)? the saving throw\b/i;
const SAVE_ENDS_B = /\b(?:ending|ends?) the (?:effect|spell|condition)\b/i;

type Damage = { dice: string; type: string; pos: number };

/** Markdown marks and "[Area of Effect]" tags removed, whitespace collapsed. */
function clean(text: string | null | undefined): string {
  return (text ?? '').replace(/\*\*/g, '').replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
}

function sentencesOf(text: string): string[] {
  return text.split(/(?<=[.!?])\s+(?=[A-Z0-9(])/).filter((s) => s !== '');
}

function damagesIn(sentence: string): Damage[] {
  const out: Damage[] = [];
  for (const m of sentence.matchAll(DAMAGE)) {
    const type = m[2].toLowerCase();
    if (!DAMAGE_TYPES.includes(type)) continue;
    out.push({ dice: m[1].replace(/\s+/g, ''), type, pos: m.index ?? 0 });
  }
  return out;
}

/** "Concentration, up to 1 minute" -> 10. Null for instantaneous or unreadable durations. */
export function durationRounds(text: string | null | undefined): number | null {
  const m = /(\d+)\s*(round|minute|hour|day)s?/i.exec(text ?? '');
  if (!m) return null;
  const n = Number(m[1]);
  const per = { round: 1, minute: 10, hour: 600, day: 600 }[m[2].toLowerCase() as 'round' | 'minute' | 'hour' | 'day'];
  return Math.min(MAX_EFFECT_ROUNDS, Math.max(1, n * per));
}

function parsePerSlot(higher: string, usesOnce: boolean): { perSlot: { dice: string; above: number } | null; warning: string | null } {
  if (higher === '') return { perSlot: null, warning: null };
  const m = /increases? by (\d+d\d+(?:\s*;\s*\d+d\d+)*)[^.]*?for each (?:spell )?slot level above (?:the )?(\d+)/i.exec(higher);
  if (!m) {
    return /\d+d\d+/.test(higher) ? { perSlot: null, warning: 'Higher-level scaling was not read. Check the dice for the slot you use.' } : { perSlot: null, warning: null };
  }
  const list = m[1].split(';').map((s) => s.trim());
  const above = Number(m[2]);
  if (list.length === 1) return { perSlot: { dice: list[0], above }, warning: null };
  // "4d4;2d4": initial damage, then the later damage. Only a one-shot later damage is unambiguous.
  if (usesOnce && list.length === 2) return { perSlot: { dice: list[1], above }, warning: null };
  return { perSlot: null, warning: 'Higher-level scaling lists several dice. It was not applied; check the dice for the slot you use.' };
}

type Candidate = { dice: string; types: string[]; damageSentence: number };

function damageFor(sentences: string[], i: number, triggerPos: number): Candidate | null {
  const here = damagesIn(sentences[i]);
  const pick = (list: Damage[], preferBefore: number | null): Candidate => {
    let chosen: Damage;
    if (preferBefore !== null) {
      const before = list.filter((d) => d.pos < preferBefore);
      chosen = before.length > 0 ? before[before.length - 1] : list.find((d) => d.pos > preferBefore) ?? list[0];
    } else {
      chosen = list[list.length - 1];
    }
    const types = Array.from(new Set(list.filter((d) => d.dice === chosen.dice).map((d) => d.type)));
    return { dice: chosen.dice, types, damageSentence: -1 };
  };
  if (here.length > 0) return { ...pick(here, triggerPos), damageSentence: i };
  // "this damage", "the same damage", "this save": the nearest earlier damage.
  if (DAMAGE_REF.test(sentences[i]) || SAVE_REF.test(sentences[i])) {
    for (let j = i - 1; j >= 0; j--) {
      const d = damagesIn(sentences[j]);
      if (d.length > 0) return { ...pick(d, null), damageSentence: j };
    }
    return null;
  }
  // "...must make a Wisdom saving throw. On a failed save, the creature takes 3d8 Radiant damage."
  const next = sentences[i + 1];
  if (next !== undefined && /\bsave\b|saving throw/i.test(sentences[i]) && /^(?:on a (?:failed|successful) save|if (?:it|the creature) fails)\b/i.test(next)) {
    const d = damagesIn(next);
    if (d.length > 0) return { ...pick(d, 0), damageSentence: i + 1 };
  }
  return null;
}

function saveFor(sentences: string[], i: number, damageSentence: number): { ability: AbilityKey; halfOnSave: boolean; ends: boolean } | null | 'unclear' {
  const own = SAVE_ABILITY.exec(sentences[i]);
  const referenced = SAVE_REF.test(sentences[i]);
  const first = Math.min(i, damageSentence);
  const last = Math.max(i, damageSentence);
  let ability: AbilityKey | null = own ? ABILITY_BY_NAME[own[1].toLowerCase()] : null;
  if (!ability && !referenced && damageSentence === i + 1 && SAVE_ABILITY.test(sentences[i])) ability = null;
  if (!ability && referenced) {
    for (let j = last; j >= 0; j--) {
      const m = SAVE_ABILITY.exec(sentences[j]);
      if (m) {
        ability = ABILITY_BY_NAME[m[1].toLowerCase()];
        break;
      }
    }
    if (!ability) return 'unclear';
  }
  if (!ability) return null;
  const scope = sentences.slice(first, Math.min(sentences.length, last + 2)).join(' ');
  return { ability, halfOnSave: HALF.test(scope), ends: SAVE_ENDS_A.test(sentences[i]) && SAVE_ENDS_B.test(sentences[i]) };
}

/**
 * Reads the turn triggers of a spell: "starts its turn in the area", "at the end of its next turn",
 * "enters the area for the first time on a turn or ends its turn there". Returns one proposal per
 * trigger and damage roll, or a refusal when the text cannot be tied to a roll with certainty.
 */
export function parseRecurringDamage(spell: {
  description: string | null;
  higher_levels?: string | null;
  duration?: string | null;
}): RecurringParse {
  const text = clean(spell.description);
  if (text === '') return { status: 'none' };
  const sentences = sentencesOf(text);
  const proposals: RecurringProposal[] = [];
  const warnings: string[] = [];
  const problems: string[] = [];
  let triggerSentences = 0;

  sentences.forEach((sentence, i) => {
    const found: { trigger: RecurringTrigger; owner: TurnOwner; pos: number }[] = [];
    const add = (re: RegExp, trigger: RecurringTrigger, owner: TurnOwner) => {
      const m = re.exec(sentence);
      if (m) found.push({ trigger, owner, pos: m.index });
    };
    add(START, 'start', 'target');
    add(END, 'end', 'target');
    add(ENTER, 'enter', 'target');
    if (/damage/i.test(sentence)) add(SOURCE_TURN, 'start', 'source');
    if (found.length === 0) return;
    triggerSentences += 1;

    for (const f of found) {
      const cand = damageFor(sentences, i, f.pos);
      if (!cand) {
        problems.push(`No damage roll could be tied to "${sentence.slice(0, 90)}".`);
        continue;
      }
      const save = saveFor(sentences, i, cand.damageSentence);
      if (save === 'unclear') {
        problems.push(`The saving throw for "${sentence.slice(0, 90)}" is not stated.`);
        continue;
      }
      if (f.owner === 'source') warnings.push('The caster uses an action or bonus action on their own turns for this; skip it when they do not.');
      proposals.push({
        trigger: f.trigger,
        turnOwner: f.owner,
        dice: cand.dice,
        damageType: cand.types[0],
        typeOptions: cand.types,
        save,
        uses: f.trigger === 'end' && NEXT_TURN.test(sentence) ? 1 : null,
        perSlot: null,
        evidence: sentence,
      });
    }
  });

  const seen = new Set<string>();
  const unique = proposals.filter((p) => {
    const key = `${p.trigger}|${p.turnOwner}|${p.dice}|${p.typeOptions.join(',')}|${p.save?.ability ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  if (unique.length === 0) {
    if (triggerSentences === 0 || !/\d+d\d+/.test(text)) return { status: 'none' };
    return { status: 'refused', reason: problems[0] ?? 'A turn trigger was found, but not with a damage roll that could be tied to it.' };
  }
  if (problems.length > 0) {
    // One reading was clear and another was not: refuse the lot rather than automate half a spell.
    return { status: 'refused', reason: problems[0] };
  }

  const higher = clean(spell.higher_levels);
  const once = unique.every((p) => p.uses === 1);
  const scaling = parsePerSlot(higher, once);
  if (scaling.warning) warnings.push(scaling.warning);
  if (/when you reach (?:5th|\d+(?:st|nd|rd|th)) level/i.test(text)) {
    warnings.push('The damage grows with the caster level. Check the dice for this caster.');
  }
  for (const p of unique) p.perSlot = scaling.perSlot;
  if (unique.some((p) => p.typeOptions.length > 1)) warnings.push('The text lets the caster choose the damage type. Pick one.');
  return { status: 'ok', proposals: unique, durationRounds: durationRounds(spell.duration), warnings: Array.from(new Set(warnings)) };
}

/** The dice of a proposal for the slot it is cast with (cantrips and unscaled spells keep the base dice). */
export function proposalDice(p: Pick<RecurringProposal, 'dice' | 'perSlot'>, slotLevel: number | null): string {
  if (!p.perSlot || slotLevel === null) return p.dice;
  return castDamageDice({ damage_dice: p.dice, per_slot_dice: p.perSlot.dice }, p.perSlot.above, slotLevel) ?? p.dice;
}

// Saving and displaying -------------------------------------------------------------------------

export const TRIGGER_LABEL: Record<RecurringTrigger, string> = {
  start: 'start of turn',
  end: 'end of turn',
  enter: 'on entering the area',
};

export type EffectLike = {
  id: string;
  label: string;
  damage: Json;
  trigger: string;
  turn_owner: string;
  ends_round: number;
  uses_left: number | null;
  target_combatant_id: string;
  source_combatant_id: string | null;
  save_ability: string | null;
  save_dc: number | null;
  save_ends: boolean;
};

export type EffectInput = {
  targetId: string;
  sourceId: string | null;
  label: string;
  dice: string;
  damageType: string;
  trigger: RecurringTrigger;
  turnOwner: TurnOwner;
  /** Rounds the effect lasts, counting the current one. */
  rounds: number;
  currentRound: number;
  uses: number | null;
  save: { ability: AbilityKey; dc: number; ends: boolean; halfOnSave: boolean } | null;
};

export type EffectRowInsert = {
  target_combatant_id: string;
  source_combatant_id: string | null;
  label: string;
  damage: Json;
  trigger: RecurringTrigger;
  turn_owner: TurnOwner;
  ends_round: number;
  uses_left: number | null;
  save_ability: string | null;
  save_dc: number | null;
  half_on_save: boolean;
  save_ends: boolean;
};

/** The row for the table, or a message to show when the form is not valid. */
export function buildEffectRow(input: EffectInput): { row: EffectRowInsert } | { error: string } {
  const label = input.label.trim().slice(0, 80);
  if (label === '') return { error: 'Give the effect a name.' };
  const terms = damageTerms(input.dice.trim(), 0);
  if (!terms) return { error: 'Damage must be dice like 2d6.' };
  const type = input.damageType.trim().toLowerCase().slice(0, 30);
  if (type === '') return { error: 'Choose a damage type.' };
  if (!Number.isInteger(input.rounds) || input.rounds < 1 || input.rounds > MAX_EFFECT_ROUNDS) {
    return { error: `Rounds must be a whole number from 1 to ${MAX_EFFECT_ROUNDS}.` };
  }
  if (input.uses !== null && (!Number.isInteger(input.uses) || input.uses < 1 || input.uses > MAX_EFFECT_ROUNDS)) {
    return { error: 'Uses must be a whole number of 1 or more.' };
  }
  if (input.save && (!Number.isInteger(input.save.dc) || input.save.dc < 1 || input.save.dc > 40)) {
    return { error: 'The save DC must be between 1 and 40.' };
  }
  if (input.turnOwner === 'source' && (input.trigger === 'enter' || input.sourceId === null)) {
    return { error: 'A caster-turn effect needs the caster in the fight.' };
  }
  return {
    row: {
      target_combatant_id: input.targetId,
      source_combatant_id: input.sourceId,
      label,
      damage: [{ type, terms }] as unknown as Json,
      trigger: input.trigger,
      turn_owner: input.turnOwner,
      ends_round: Math.max(1, input.currentRound) + input.rounds - 1,
      uses_left: input.uses,
      save_ability: input.save?.ability ?? null,
      save_dc: input.save?.dc ?? null,
      half_on_save: input.save?.halfOnSave ?? true,
      save_ends: input.save?.ends ?? false,
    },
  };
}

/** "2d6 acid" (several parts joined with " + "). */
export function damageSummary(damage: Json): string {
  if (!Array.isArray(damage)) return '';
  const parts: string[] = [];
  for (const p of damage) {
    if (typeof p !== 'object' || p === null || Array.isArray(p)) continue;
    const r = p as { type?: unknown; terms?: unknown };
    if (!Array.isArray(r.terms)) continue;
    const dice = formatTerms(r.terms as Term[]);
    parts.push(`${dice}${typeof r.type === 'string' && r.type !== '' ? ` ${r.type}` : ''}`);
  }
  return parts.join(' + ');
}

/** Rounds left counting the current one; 0 once it has run out. */
export function roundsLeft(endsRound: number, round: number): number {
  return Math.max(0, endsRound - Math.max(round, 1) + 1);
}

export function effectLine(e: EffectLike, round: number): string {
  const left = roundsLeft(e.ends_round, round);
  const trigger = TRIGGER_LABEL[e.trigger as RecurringTrigger] ?? e.trigger;
  const save = e.save_ability && e.save_dc ? `, DC ${e.save_dc} ${e.save_ability.toUpperCase()} save${e.save_ends ? ' ends it' : ''}` : '';
  const uses = e.uses_left !== null ? `, ${e.uses_left === 1 ? 'once' : `${e.uses_left} times`}` : '';
  return `${e.label}: ${damageSummary(e.damage)}, ${trigger}${save}${uses}, ${left === 1 ? '1 round' : `${left} rounds`} left`;
}

export type DueEffects = { start: EffectLike[]; end: EffectLike[] };

/**
 * What is due now: the effects whose turn it is. `rolled` holds the effects that already have a card
 * this round, so a reload or a second click never rolls the same trigger twice. 'enter' effects are
 * never due by themselves.
 */
export function dueEffects(
  effects: EffectLike[],
  state: { round: number; currentId: string | null },
  rolled: ReadonlySet<string>,
): DueEffects {
  const out: DueEffects = { start: [], end: [] };
  if (state.round < 1 || state.currentId === null) return out;
  for (const e of effects) {
    if (e.ends_round < state.round || rolled.has(e.id)) continue;
    const turnOf = e.turn_owner === 'source' ? e.source_combatant_id : e.target_combatant_id;
    if (turnOf !== state.currentId) continue;
    if (e.trigger === 'start') out.start.push(e);
    else if (e.trigger === 'end') out.end.push(e);
  }
  return out;
}

export function recurringErrorText(message: string | undefined): string {
  const m = (message ?? '').toLowerCase();
  if (m.includes('already rolled')) return 'That effect was already rolled this round.';
  if (m.includes('invalid recurring')) return 'That effect cannot be rolled right now.';
  return 'Could not roll the damage. Try again.';
}
