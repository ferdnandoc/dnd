import { describe, expect, it } from 'vitest';
import { pickRandomOption, suggestNames } from './random';

const opts = [{ value: 'Elf' }, { value: 'Dwarf' }, { value: 'Human' }];

describe('pickRandomOption', () => {
  it('picks by the random number', () => {
    expect(pickRandomOption(opts, () => 0)).toBe('Elf');
    expect(pickRandomOption(opts, () => 0.99)).toBe('Human');
  });
  it('does not repeat the value to avoid when there is another', () => {
    expect(pickRandomOption(opts, () => 0, 'Elf')).toBe('Dwarf');
  });
  it('returns the only option even when it is the one to avoid', () => {
    expect(pickRandomOption([{ value: 'Elf' }], () => 0, 'Elf')).toBe('Elf');
  });
  it('is null for an empty list and skips blank values', () => {
    expect(pickRandomOption([], () => 0)).toBeNull();
    expect(pickRandomOption([{ value: ' ' }], () => 0)).toBeNull();
  });
});

describe('suggestNames', () => {
  it('uses the pool of the species and gives distinct names', () => {
    const names = suggestNames('High Elf', 4, () => 0);
    expect(names).toHaveLength(4);
    expect(new Set(names).size).toBe(4);
    expect(names[0]).toBe('Aelar');
  });
  it('falls back to generic names for an unknown species', () => {
    expect(suggestNames('Warforged', 3, () => 0)).toEqual(['Aldric', 'Mirela', 'Tomas']);
  });
  it('never returns the names to avoid and caps at the pool size', () => {
    const names = suggestNames('Halfling', 20, () => 0, ['pip']);
    expect(names).not.toContain('Pip');
    expect(names).toHaveLength(7);
  });
});
