import { cleanActionText } from '@/lib/monsterActionText';
import type { MonsterAction } from '@/lib/monsterActions';

/**
 * Reads a monster's "Multiattack" text and turns it into an ordered list of attacks to declare.
 * Pure: it never rolls and never touches the database. Names are matched against the monster's
 * own actions, and anything that cannot be matched is reported as a warning instead of guessed.
 */

/** One attack of the sequence. More than one choice means the GM picks (for example "Scimitar or Shortbow in any combination"). */
export type MultiattackStep = { choices: string[] };
/** One complete way to run the Multiattack. Several options means the text offers alternatives ("... or it makes three ..."). */
export type MultiattackOption = { label: string; steps: MultiattackStep[] };
export type MultiattackPlan = { options: MultiattackOption[]; warnings: string[] };

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, once: 1, two: 2, twice: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};
const COUNT = '(?:\\d+|a|an|one|once|two|twice|three|four|five|six|seven|eight|nine|ten|eleven|twelve)';
const COUNT_AT_START = new RegExp(`^(${COUNT})\\s+(.*)$`, 'i');
const ALT_MARK = '¦';
const ALT_SPLIT = new RegExp(`,?\\s+or\\s+(?=(?:it\\s+)?(?:then\\s+)?(?:makes?\\s+)?${COUNT}\\b)`, 'gi');
const ANY_COMBINATION = new RegExp(`\\b(${COUNT})\\s+(?:\\w+\\s+)?attacks?,?\\s+using\\s+(.+?)\\s+in\\s+any\\s+combination`, 'i');
const GENERIC_WORDS = /^(?:(?:melee|ranged|weapon|spell|or|and)\s*)+$/i;
const MAX_OPTIONS = 12;

function toCount(word: string): number {
  const lower = word.toLowerCase();
  return /^\d+$/.test(lower) ? Number(lower) : (NUMBER_WORDS[lower] ?? NaN);
}

/** Lowercase words, parentheses removed, determiners dropped, last word singular. */
export function normalizeAttackName(raw: string): string {
  const words = raw
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  while (words.length > 1 && ['its', 'his', 'her', 'their', 'the', 'a', 'an'].includes(words[0])) words.shift();
  if (words.length === 0) return '';
  const last = words[words.length - 1];
  if (last.length > 3 && last.endsWith('ies')) words[words.length - 1] = `${last.slice(0, -3)}y`;
  else if (last.length > 3 && last.endsWith('s') && !last.endsWith('ss')) words[words.length - 1] = last.slice(0, -1);
  return words.join(' ');
}

type Unit = { count: number; names: string[] };
type ParsedAlt = { units: Unit[]; header: number | null; notes: string[] };

function parseAlternative(text: string): ParsedAlt {
  const units: Unit[] = [];
  const notes: string[] = [];
  let header: number | null = null;
  const pieces = text.split(/\s*(?:[:;,]|\band\b|\bthen\b)\s*/i).map((p) => p.trim()).filter(Boolean);
  for (const original of pieces) {
    let piece = original.replace(/\s+if available$/i, '');
    if (/^(?:and|or)$/i.test(piece)) continue;
    const hasMakes = /\bmakes?\b/i.test(piece);
    if (!hasMakes && /\b(?:uses?|casts?|can|either)\b/i.test(piece)) {
      notes.push(`Not automated: "${original}".`);
      continue;
    }
    piece = piece.replace(/^.*?\bmakes?\s+/i, '');
    const m = COUNT_AT_START.exec(piece);
    if (!m) {
      if (GENERIC_WORDS.test(piece)) continue;
      notes.push(`Could not read "${original}".`);
      units.push({ count: NaN, names: [piece] });
      continue;
    }
    const count = toCount(m[1]);
    const rest = m[2]
      .replace(/^(?:(?:melee|ranged|weapon|spell)\s+)*attacks?\b\s*/i, '')
      .replace(/^with\s+/i, '')
      .replace(/^(?:its|his|her|their|the|a|an)\s+/i, '')
      .replace(/\s+attacks?$/i, '')
      .trim();
    if (rest === '' || GENERIC_WORDS.test(rest)) {
      header = (header ?? 0) + count;
      continue;
    }
    units.push({ count, names: rest.split(/\s+or\s+/i).map((n) => n.trim()).filter(Boolean) });
  }
  return { units, header, notes };
}

type Candidate = { units: Unit[]; header: number | null; hasAlternatives: boolean; notes: string[] };

function parseSentence(sentence: string): Candidate[] {
  const s = sentence.replace(/\.\s*$/, '');
  const any = ANY_COMBINATION.exec(s);
  if (any) {
    const names = any[2].split(/\s*,\s*(?:(?:or|and)\s+)?|\s+(?:or|and)\s+/i).map((n) => n.trim()).filter(Boolean);
    return [{ units: Array.from({ length: toCount(any[1]) }, () => ({ count: 1, names })), header: null, hasAlternatives: false, notes: [] }];
  }
  const alts = s.replace(ALT_SPLIT, ` ${ALT_MARK} `).split(ALT_MARK);
  const hasAlternatives = alts.length > 1;
  return alts.map((a) => ({ ...parseAlternative(a), hasAlternatives }));
}

function findAction(name: string, actions: MonsterAction[]): { action: MonsterAction | null; warning: string | null } {
  const wanted = normalizeAttackName(name);
  const hits = actions.filter((a) => wanted !== '' && normalizeAttackName(a.name) === wanted);
  if (hits.length === 0) return { action: null, warning: `No action named "${name}" on this monster.` };
  if (hits.length > 1) return { action: null, warning: `More than one action matches "${name}".` };
  if (hits[0].parsed.kind !== 'attack') return { action: null, warning: `"${hits[0].name}" is not read as an attack roll.` };
  return { action: hits[0], warning: null };
}

function labelOf(steps: MultiattackStep[]): string {
  const parts: string[] = [];
  let i = 0;
  while (i < steps.length) {
    const key = steps[i].choices.join(' / ');
    let n = 1;
    while (i + n < steps.length && steps[i + n].choices.join(' / ') === key) n++;
    parts.push(n > 1 ? `${n} x ${key}` : key);
    i += n;
  }
  return parts.join(', ');
}

export function isMultiattackName(name: string): boolean {
  return /^multiattack\b/i.test(name.trim());
}

/**
 * `multiattack` is the Multiattack action itself; `actions` are the monster's actions (the
 * Multiattack entry is ignored if present). Returns no option, plus warnings, when the text
 * cannot be matched with certainty.
 */
export function planMultiattack(multiattack: Pick<MonsterAction, 'desc'>, actions: MonsterAction[]): MultiattackPlan {
  const pool = actions.filter((a) => !isMultiattackName(a.name));
  const warnings: string[] = [];
  const addWarning = (w: string) => {
    if (!warnings.includes(w)) warnings.push(w);
  };
  const sentences = cleanActionText(multiattack.desc)
    .split(/(?<=\.)\s+(?=[A-Z])/)
    .filter((s) => /\bmakes?\b/i.test(s));
  if (sentences.length === 0) {
    return { options: [], warnings: ['The Multiattack text does not say which attacks to make.'] };
  }

  let combined: MultiattackStep[][] = [[]];
  for (const sentence of sentences) {
    const valid: MultiattackStep[][] = [];
    for (const cand of parseSentence(sentence)) {
      cand.notes.forEach(addWarning);
      if (cand.units.length === 0) {
        if (cand.header !== null) addWarning('The text gives a number of attacks but does not name them.');
        continue;
      }
      if (cand.units.some((u) => !Number.isFinite(u.count))) continue;
      const total = cand.units.reduce((n, u) => n + u.count, 0);
      if (!cand.hasAlternatives && cand.header !== null && cand.header !== total) {
        addWarning(`The text says ${cand.header} attacks but lists ${total}.`);
        continue;
      }
      const steps: MultiattackStep[] = [];
      let ok = true;
      for (const unit of cand.units) {
        const choices: string[] = [];
        for (const name of unit.names) {
          const found = findAction(name, pool);
          if (!found.action) {
            addWarning(found.warning ?? `Could not match "${name}".`);
            ok = false;
          } else if (!choices.includes(found.action.name)) choices.push(found.action.name);
        }
        for (let i = 0; i < unit.count; i++) steps.push({ choices });
      }
      if (ok && steps.length > 0) valid.push(steps);
    }
    if (valid.length === 0) return { options: [], warnings };
    combined = combined.flatMap((head) => valid.map((tail) => [...head, ...tail])).slice(0, MAX_OPTIONS);
  }
  return { options: combined.map((steps) => ({ label: labelOf(steps), steps })), warnings };
}
