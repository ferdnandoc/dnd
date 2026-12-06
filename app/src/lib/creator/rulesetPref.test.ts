import { describe, expect, it } from 'vitest';
import { parseRulesetPref } from './rulesetPref';

describe('parseRulesetPref', () => {
  it('defaults to all when nothing is stored', () => {
    expect(parseRulesetPref(null, ['5e', '5.5e'])).toBe('all');
    expect(parseRulesetPref('', ['5e'])).toBe('all');
  });
  it('restores a stored ruleset that is available', () => {
    expect(parseRulesetPref('5e', ['5e', '5.5e'])).toBe('5e');
    expect(parseRulesetPref('5.5e', ['5.5e'])).toBe('5.5e');
  });
  it('falls back to all for unknown values or unavailable rulesets', () => {
    expect(parseRulesetPref('2014', ['5e'])).toBe('all');
    expect(parseRulesetPref('srd', ['5e'])).toBe('all');
  });
});
