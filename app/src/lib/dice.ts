export const DICE_LIMITS = {
  maxExpressionLength: 200,
  maxTerms: 20,
  maxDicePerTerm: 100,
  minSides: 2,
  maxSides: 1000,
  maxConstant: 10000,
} as const;

export type DiceTerm = {
  type: 'dice';
  sign: 1 | -1;
  count: number;
  sides: number;
  keep: { mode: 'h' | 'l'; n: number } | null;
};
export type ConstTerm = { type: 'const'; sign: 1 | -1; value: number };
export type Term = DiceTerm | ConstTerm;

// What the server returns inside chat_messages.roll
export type RolledTerm =
  | (DiceTerm & { rolls: number[]; kept: boolean[]; subtotal: number })
  | (ConstTerm & { subtotal: number });
export type RollPayload = { expression: string; terms: RolledTerm[]; total: number };

export type DiceParseResult =
  | { ok: true; terms: Term[]; label: string }
  | { ok: false; error: string };

const ERR_EMPTY = 'Type a roll, like 1d20+5.';
const ERR_TOO_LONG = `Roll expression is too long (max ${DICE_LIMITS.maxExpressionLength} characters).`;
const ERR_TOO_MANY_TERMS = `Too many terms (max ${DICE_LIMITS.maxTerms}).`;
const ERR_COUNT = `Each term can roll between 1 and ${DICE_LIMITS.maxDicePerTerm} dice.`;
const ERR_SIDES = `Dice must have between ${DICE_LIMITS.minSides} and ${DICE_LIMITS.maxSides} sides.`;
const ERR_KEEP = 'Cannot keep more dice than are rolled.';
const ERR_CONSTANT = `Constants must be ${DICE_LIMITS.maxConstant} or less.`;
const ERR_INVALID = 'Invalid roll expression.';

// sign, dice count, sides, keep mode, keep n, constant
const TERM_PATTERN = /([+-]?)(?:(\d*)d(\d+)(?:k([hl])(\d+))?|(\d+))/y;

function fail(error: string): DiceParseResult {
  return { ok: false, error };
}

export function parseDiceExpression(input: string): DiceParseResult {
  const hash = input.indexOf('#');
  const expression = hash === -1 ? input : input.slice(0, hash);
  const label = hash === -1 ? '' : input.slice(hash + 1).trim();

  // Whitespace is legal only at the ends and around the +/- operators; any
  // that is left sits inside a term (like "1d20 5") and makes it invalid.
  const text = expression.trim().replace(/\s*([+-])\s*/g, '$1').toLowerCase();
  if (text === '') return fail(ERR_EMPTY);
  if (expression.length > DICE_LIMITS.maxExpressionLength) return fail(ERR_TOO_LONG);
  if (/\s/.test(text)) return fail(ERR_INVALID);

  const terms: Term[] = [];
  let pos = 0;
  while (pos < text.length) {
    TERM_PATTERN.lastIndex = pos;
    const m = TERM_PATTERN.exec(text);
    if (!m) return fail(ERR_INVALID);
    const [whole, signText, countText, sidesText, keepMode, keepN, constText] = m;
    // The sign is only optional on the first term.
    if (pos > 0 && signText === '') return fail(ERR_INVALID);
    pos += whole.length;

    const sign: 1 | -1 = signText === '-' ? -1 : 1;
    if (constText !== undefined) {
      terms.push({ type: 'const', sign, value: Number(constText) });
    } else {
      terms.push({
        type: 'dice',
        sign,
        count: countText === '' ? 1 : Number(countText),
        sides: Number(sidesText),
        keep: keepMode ? { mode: keepMode as 'h' | 'l', n: Number(keepN) } : null,
      });
    }
  }

  if (terms.length > DICE_LIMITS.maxTerms) return fail(ERR_TOO_MANY_TERMS);

  for (const term of terms) {
    if (term.type === 'const') {
      if (term.value > DICE_LIMITS.maxConstant) return fail(ERR_CONSTANT);
      continue;
    }
    if (term.count < 1 || term.count > DICE_LIMITS.maxDicePerTerm) return fail(ERR_COUNT);
    if (term.sides < DICE_LIMITS.minSides || term.sides > DICE_LIMITS.maxSides) return fail(ERR_SIDES);
    if (term.keep && (term.keep.n < 1 || term.keep.n > term.count)) return fail(ERR_KEEP);
  }

  return { ok: true, terms, label };
}

export function formatTerms(terms: Term[]): string {
  return terms
    .map((term, i) => {
      const sign = term.sign === -1 ? '-' : i === 0 ? '' : '+';
      if (term.type === 'const') return `${sign}${term.value}`;
      const keep = term.keep ? `k${term.keep.mode}${term.keep.n}` : '';
      return `${sign}${term.count}d${term.sides}${keep}`;
    })
    .join('');
}
