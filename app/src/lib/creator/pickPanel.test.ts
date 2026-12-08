import { describe, expect, it } from 'vitest';
import type { PickOption } from '../characterOptions';
import { editionBadge, isHidden, panelMode } from './pickPanel';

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
