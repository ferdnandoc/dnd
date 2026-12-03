import { describe, expect, it } from 'vitest';
import { actionKindOf, matchesActionFilter } from './actionKind';

describe('actionKindOf', () => {
  it.each([
    ['1 action', 'action'],
    ['Action', 'action'],
    ['1 bonus action', 'bonus'],
    ['Bonus Action', 'bonus'],
    ['1 reaction', 'reaction'],
    ['1 reaction, which you take when you are hit', 'reaction'],
    ['1 minute', 'other'],
    ['1 hour', 'other'],
    ['', 'other'],
  ])('%s is %s', (text, kind) => expect(actionKindOf(text)).toBe(kind));
  it('treats null and undefined as other', () => {
    expect(actionKindOf(null)).toBe('other');
    expect(actionKindOf(undefined)).toBe('other');
  });
});

describe('matchesActionFilter', () => {
  it('all matches everything', () => expect(matchesActionFilter('all', '1 minute')).toBe(true));
  it('matches only its own kind', () => {
    expect(matchesActionFilter('bonus', '1 bonus action')).toBe(true);
    expect(matchesActionFilter('bonus', '1 action')).toBe(false);
  });
});
