import { describe, expect, it } from 'vitest';
import { formatTerms, parseDiceExpression } from '@/lib/dice';

const d = (count: number, sides: number, sign: 1 | -1 = 1, keep: { mode: 'h' | 'l'; n: number } | null = null) =>
  ({ type: 'dice' as const, sign, count, sides, keep });
const c = (value: number, sign: 1 | -1 = 1) => ({ type: 'const' as const, sign, value });

describe('parseDiceExpression', () => {
  it.each([
    ['2d6', [d(2, 6)]],
    ['d20', [d(1, 20)]],
    ['1d20+5', [d(1, 20), c(5)]],
    ['1d20-1', [d(1, 20), c(1, -1)]],
    ['1d20+2d4+3', [d(1, 20), d(2, 4), c(3)]],
    ['2d20kh1', [d(2, 20, 1, { mode: 'h', n: 1 })]],
    ['4d6kh3', [d(4, 6, 1, { mode: 'h', n: 3 })]],
    ['2d20kl1', [d(2, 20, 1, { mode: 'l', n: 1 })]],
    ['1d4-10', [d(1, 4), c(10, -1)]],
    ['5', [c(5)]],
    ['-1d4+2', [d(1, 4, -1), c(2)]],
    ['100d1000', [d(100, 1000)]],
  ])('parses %s', (input, terms) => {
    expect(parseDiceExpression(input)).toEqual({ ok: true, terms, label: '' });
  });

  it('ignores case and whitespace', () => {
    expect(parseDiceExpression('  2D20KH1 + 5 ')).toEqual({
      ok: true, terms: [d(2, 20, 1, { mode: 'h', n: 1 }), c(5)], label: '',
    });
  });

  it.each([
    ['1d20 +5', [d(1, 20), c(5)]],
    ['1d20+ 5', [d(1, 20), c(5)]],
    ['1d20 - 1', [d(1, 20), c(1, -1)]],
    ['- 1d4 + 2', [d(1, 4, -1), c(2)]],
  ])('allows whitespace around operators in %j', (input, terms) => {
    expect(parseDiceExpression(input)).toEqual({ ok: true, terms, label: '' });
  });

  it('reads the label after #', () => {
    expect(parseDiceExpression('1d20+5 # Stealth check ')).toEqual({
      ok: true, terms: [d(1, 20), c(5)], label: 'Stealth check',
    });
  });

  it.each([
    ['', 'Type a roll, like 1d20+5.'],
    ['   ', 'Type a roll, like 1d20+5.'],
    ['# only label', 'Type a roll, like 1d20+5.'],
    ['1d20+'.repeat(50) + '1', 'Roll expression is too long (max 200 characters).'],
    [Array(21).fill('1').join('+'), 'Too many terms (max 20).'],
    ['0d6', 'Each term can roll between 1 and 100 dice.'],
    ['101d6', 'Each term can roll between 1 and 100 dice.'],
    ['1d1', 'Dice must have between 2 and 1000 sides.'],
    ['1d1001', 'Dice must have between 2 and 1000 sides.'],
    ['2d20kh3', 'Cannot keep more dice than are rolled.'],
    ['2d20kh0', 'Cannot keep more dice than are rolled.'],
    ['1d20+10001', 'Constants must be 10000 or less.'],
    ['1d20++5', 'Invalid roll expression.'],
    ['1d20+', 'Invalid roll expression.'],
    ['2d', 'Invalid roll expression.'],
    ['(1d6+1)*2', 'Invalid roll expression.'],
    ['1d6!', 'Invalid roll expression.'],
    ['hello', 'Invalid roll expression.'],
    ['1.5d6', 'Invalid roll expression.'],
    ['1d20 5', 'Invalid roll expression.'],
    ['1 d20', 'Invalid roll expression.'],
    ['1d 20', 'Invalid roll expression.'],
    ['2d20 kh1', 'Invalid roll expression.'],
    ['2d20k h1', 'Invalid roll expression.'],
    ['10 0d6', 'Invalid roll expression.'],
  ])('rejects %j', (input, error) => {
    expect(parseDiceExpression(input)).toEqual({ ok: false, error });
  });
});

describe('formatTerms', () => {
  it.each([
    [[d(1, 20), c(5)], '1d20+5'],
    [[d(2, 20, 1, { mode: 'h', n: 1 }), c(1, -1)], '2d20kh1-1'],
    [[d(1, 4, -1), c(2)], '-1d4+2'],
    [[d(4, 6, 1, { mode: 'l', n: 3 })], '4d6kl3'],
  ])('formats %j', (terms, text) => {
    expect(formatTerms(terms)).toBe(text);
  });

  it('round-trips through the parser', () => {
    const parsed = parseDiceExpression('2D20KH1 + 1d4 - 3');
    expect(parsed.ok && formatTerms(parsed.terms)).toBe('2d20kh1+1d4-3');
  });
});
