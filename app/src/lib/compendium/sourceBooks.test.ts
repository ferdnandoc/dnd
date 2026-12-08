import { describe, expect, it } from 'vitest';
import { bookName } from './sourceBooks';

describe('bookName', () => {
  it('returns the short and full names', () => {
    expect(bookName('XPHB', 'short')).toBe('PHB 2024');
    expect(bookName('XPHB', 'full')).toBe("Player's Handbook (2024)");
    expect(bookName('TCE', 'short')).toBe("Tasha's");
  });

  it('returns the code for an unknown book', () => {
    expect(bookName('ZZZ', 'short')).toBe('ZZZ');
    expect(bookName('ZZZ', 'full')).toBe('ZZZ');
  });

  it('keeps the code as the name for books without a known title', () => {
    expect(bookName('AU', 'short')).toBe('AU');
    expect(bookName('RHW', 'full')).toBe('RHW');
  });
});
