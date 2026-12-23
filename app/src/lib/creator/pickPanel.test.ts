import { describe, expect, it } from 'vitest';
import type { PickOption } from '../characterOptions';
import { editionBadge, isHidden, lookupPicked, optionPicked, panelMode, tileEdition } from './pickPanel';

describe('panelMode', () => {
  it('shows the suggestions when nothing is chosen', () => {
    expect(panelMode('', false, false)).toBe('suggestions');
    expect(panelMode('   ', false, false)).toBe('suggestions');
  });

  it('shows the detail of a compendium choice', () => {
    expect(panelMode('Elf', true, false)).toBe('detail');
  });

  it('shows the custom form when it was opened, whatever is chosen', () => {
    expect(panelMode('', false, true)).toBe('custom');
    expect(panelMode('Elf', true, true)).toBe('custom');
  });

  it('shows the custom form for a typed name that is not in the compendium', () => {
    expect(panelMode('Moon Folk', false, false)).toBe('custom');
  });
});

describe('isHidden', () => {
  const shown: PickOption[] = [{ value: 'Elf' }, { value: 'Human' }];

  it('is false when nothing is chosen', () => {
    expect(isHidden('', shown)).toBe(false);
  });

  it('is false when the choice is in the shown list', () => {
    expect(isHidden('Elf', shown)).toBe(false);
  });

  it('is true when the filters leave the choice out', () => {
    expect(isHidden('Dwarf', shown)).toBe(true);
    expect(isHidden('Dwarf', [])).toBe(true);
  });
});

describe('editionBadge', () => {
  it('names the rules year, or SRD', () => {
    expect(editionBadge('5.5e')).toBe('2024');
    expect(editionBadge('5e')).toBe('2014');
    expect(editionBadge('srd')).toBe('SRD');
    expect(editionBadge(undefined)).toBeNull();
  });
});

describe('lookupPicked and optionPicked', () => {
  const merged = { Elf: { n: 'elf' }, Tabaxi: { n: 'tabaxi-2014' } };
  const view = { Elf: { n: 'elf' } };

  it('finds the name in the picked view first', () => {
    expect(lookupPicked('Elf', view, merged)).toEqual({ n: 'elf' });
  });

  it('falls back to the merged list for a 2014-only name in an old draft view', () => {
    expect(lookupPicked('Tabaxi', view, merged)).toEqual({ n: 'tabaxi-2014' });
  });

  it('is null for an empty or unknown name', () => {
    expect(lookupPicked('', view, merged)).toBeNull();
    expect(lookupPicked('Moon Folk', view, merged)).toBeNull();
  });

  it('does the same for options', () => {
    const all: PickOption[] = [{ value: 'Elf' }, { value: 'Tabaxi' }];
    expect(optionPicked('Tabaxi', [{ value: 'Elf' }], all)).toEqual({ value: 'Tabaxi' });
    expect(optionPicked('', all, all)).toBeNull();
    expect(optionPicked('Nope', all, all)).toBeNull();
  });
});

describe('tileEdition', () => {
  it('drops the edition when the book name already says it', () => {
    expect(tileEdition('2024', 'PHB 2024')).toBeNull();
  });

  it('keeps the edition for other books and when there is no book', () => {
    expect(tileEdition('2014', "Xanathar's")).toBe('2014');
    expect(tileEdition('SRD', null)).toBe('SRD');
    expect(tileEdition(null, 'RHW')).toBeNull();
  });
});
