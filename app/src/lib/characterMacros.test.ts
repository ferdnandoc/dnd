import { describe, expect, it } from 'vitest';
import { planMacro, validateMacroInput } from './characterMacros';
import { attributesFromSheet } from './roll20Macro';

const attrs = attributesFromSheet({
  abilities: { str: { score: 16, modifier: 3 } },
  proficiencyBonus: 2,
});

describe('validateMacroInput', () => {
  it('trims and accepts', () => {
    expect(validateMacroInput(' Hit ', ' /roll 1d20 ')).toEqual({ ok: true, value: { name: 'Hit', body: '/roll 1d20' } });
  });
  it('rejects blanks and long input', () => {
    expect(validateMacroInput('', 'x').ok).toBe(false);
    expect(validateMacroInput('a', '  ').ok).toBe(false);
    expect(validateMacroInput('a'.repeat(81), 'x').ok).toBe(false);
    expect(validateMacroInput('a', 'x'.repeat(2001)).ok).toBe(false);
  });
});

describe('planMacro', () => {
  it('resolves sheet attributes into roll terms', () => {
    const p = planMacro('/roll [[1d20+@{strength_mod}]]', attrs);
    expect(p.runnable).toBe(true);
    expect(p.rolls).toHaveLength(1);
    expect(p.rolls[0].terms).toEqual([
      { type: 'dice', sign: 1, count: 1, sides: 20, keep: null },
      { type: 'const', sign: 1, value: 3 },
    ]);
  });
  it('is not runnable with warnings', () => {
    const p = planMacro('/roll [[1d20+@{bogus}]]', attrs);
    expect(p.runnable).toBe(false);
    expect(p.result.warnings.length).toBeGreaterThan(0);
  });
  it('refuses API commands', () => {
    expect(planMacro('!power x', attrs).runnable).toBe(false);
  });
  it('warns when there are no rolls', () => {
    const p = planMacro('hello', attrs);
    expect(p.runnable).toBe(false);
    expect(p.result.warnings).toContain('No rolls found in this macro.');
  });
});
