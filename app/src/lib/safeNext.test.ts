import { describe, expect, it } from 'vitest';
import { safeNextPath } from './safeNext';

describe('safeNextPath', () => {
  it('keeps internal paths with query', () => {
    expect(safeNextPath('/campaigns/abc?x=1')).toBe('/campaigns/abc?x=1');
  });
  it('falls back for missing or external targets', () => {
    for (const v of [null, undefined, '', 'https://evil.test', '//evil.test', '/\\evil.test', 'campaigns', 'javascript:alert(1)', '/a\nb', '/%0d/x', '/..//evil.com', '/.//evil.com', '/%2e%2e//evil.com', '/a/../..//evil.com']) {
      expect(safeNextPath(v)).toBe('/campaigns');
    }
  });
  it('never returns to welcome, login or auth', () => {
    expect(safeNextPath('/welcome')).toBe('/campaigns');
    expect(safeNextPath('/welcome?next=/x')).toBe('/campaigns');
    expect(safeNextPath('/login')).toBe('/campaigns');
    expect(safeNextPath('/auth/callback')).toBe('/campaigns');
  });
});
