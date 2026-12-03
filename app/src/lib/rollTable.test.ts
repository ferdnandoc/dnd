import { describe, expect, it } from 'vitest';
import { entriesToText, parseEntries, parseTableText, rollTable } from './rollTable';

describe('roll tables', () => {
  const t = [{ weight: 1, text: 'Rats' }, { weight: 3, text: 'Wolves' }];
  it('picks by weight', () => {
    expect(rollTable(t, () => 0)?.text).toBe('Rats');
    expect(rollTable(t, () => 0.24)?.text).toBe('Rats');
    expect(rollTable(t, () => 0.26)?.text).toBe('Wolves');
    expect(rollTable(t, () => 0.999)?.text).toBe('Wolves');
  });
  it('returns null for an empty table', () => {
    expect(rollTable([], () => 0.5)).toBeNull();
  });
  it('parses the text format and round-trips it', () => {
    const e = parseTableText('Rats\n3: Wolves\n\n  \n2 - Bandits');
    expect(e).toEqual([{ weight: 1, text: 'Rats' }, { weight: 3, text: 'Wolves' }, { weight: 2, text: 'Bandits' }]);
    expect(parseTableText(entriesToText(e))).toEqual(e);
  });
  it('cleans bad jsonb', () => {
    expect(parseEntries('x')).toEqual([]);
    expect(parseEntries([{ text: ' a ', weight: 99999 }, { text: '' }, null])).toEqual([{ weight: 1000, text: 'a' }]);
  });
});
