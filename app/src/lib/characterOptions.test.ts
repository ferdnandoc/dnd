import { describe, expect, it } from 'vitest';
import { PLAYER_ENTRY_CATEGORIES } from '@/lib/compendium/kinds';
import {
  CREATOR_PICK_CATEGORIES,
  alignmentOptions,
  allowedPackIds,
  buildOptions,
  buildRows,
  filterOptions,
  firstActive,
  moveActive,
  normalizeName,
  withCurrent,
  type PackInfo,
} from './characterOptions';

const packs: PackInfo[] = [
  { id: 'srd', name: 'SRD 5.2.1', edition: '2024', visibility: 'public' },
  { id: 'old', name: 'Old book', edition: '2014', visibility: 'public' },
  { id: 'camp', name: 'Campaign book', edition: '2024', visibility: 'campaigns' },
  { id: 'other', name: 'Other campaign book', edition: '2024', visibility: 'campaigns' },
  { id: 'priv', name: 'Private', edition: '2024', visibility: 'private' },
];

describe('allowedPackIds', () => {
  it('keeps public packs and the ones linked to the campaign', () => {
    expect([...allowedPackIds(packs, ['camp'], true)].sort()).toEqual(['camp', 'old', 'srd']);
  });
  it('without link information keeps the campaign packs the database lets the reader see', () => {
    expect([...allowedPackIds(packs, [], false)].sort()).toEqual(['camp', 'old', 'other', 'srd']);
  });
  it('never adds a private pack unless it is linked', () => {
    expect(allowedPackIds(packs, [], false).has('priv')).toBe(false);
    expect(allowedPackIds(packs, ['priv'], true).has('priv')).toBe(true);
  });
});

describe('buildOptions', () => {
  const allowed = new Set(['srd', 'old', 'camp']);
  it('dedupes by name ignoring case and accents, preferring 2024', () => {
    const out = buildOptions(
      [
        { name: 'Elf', edition: '2014', pack_id: 'old' },
        { name: 'elf', edition: '2024', pack_id: 'srd' },
        { name: 'Dwarf', edition: '2024', pack_id: 'srd' },
      ],
      packs,
      allowed,
    );
    expect(out.map((o) => o.value)).toEqual(['Dwarf', 'elf']);
  });
  it('drops packs that are not allowed and blank names', () => {
    const out = buildOptions(
      [
        { name: 'Human', edition: '2024', pack_id: 'srd' },
        { name: 'Secret', edition: '2024', pack_id: 'other' },
        { name: '  ', edition: '2024', pack_id: 'srd' },
      ],
      packs,
      allowed,
    );
    expect(out.map((o) => o.value)).toEqual(['Human']);
  });
  it('sorts by name and names the book when books are mixed', () => {
    const out = buildOptions(
      [
        { name: 'Zebra', edition: '2024', pack_id: 'srd' },
        { name: 'Aarakocra', edition: '2024', pack_id: 'camp' },
      ],
      packs,
      allowed,
    );
    expect(out).toEqual([
      { value: 'Aarakocra', detail: 'Campaign book' },
      { value: 'Zebra', detail: 'SRD 5.2.1' },
    ]);
  });
  it('adds no detail for a single book and edition', () => {
    expect(buildOptions([{ name: 'Human', edition: '2024', pack_id: 'srd' }], packs, allowed)).toEqual([{ value: 'Human' }]);
  });
});

describe('withCurrent', () => {
  const opts = [{ value: 'Elf' }, { value: 'Human' }];
  it('leaves the list alone when the value is in it or empty', () => {
    expect(withCurrent(opts, 'Elf')).toBe(opts);
    expect(withCurrent(opts, '')).toBe(opts);
    expect(withCurrent(opts, '   ')).toBe(opts);
  });
  it('adds a value outside the list on top, exactly as stored', () => {
    expect(withCurrent(opts, 'Half-Drow')[0]).toEqual({ value: 'Half-Drow', detail: 'Current value', current: true });
    expect(withCurrent(opts, 'elf')[0].value).toBe('elf');
  });
});

describe('filterOptions', () => {
  const opts = [{ value: 'Half-Elf' }, { value: 'Elf' }, { value: 'Dwarf' }, { value: 'Eladrin' }];
  it('puts prefix matches before inner matches, ignoring accents and case', () => {
    expect(filterOptions(opts, 'EL').map((o) => o.value)).toEqual(['Elf', 'Eladrin', 'Half-Elf']);
    expect(normalizeName('  Élfo  Negro ')).toBe('elfo negro');
  });
  it('returns everything for an empty search and nothing for no match', () => {
    expect(filterOptions(opts, ' ')).toBe(opts);
    expect(filterOptions(opts, 'zzz')).toEqual([]);
  });
});

describe('buildRows', () => {
  const opts = Array.from({ length: 130 }, (_, i) => ({ value: `Name ${String(i).padStart(3, '0')}` }));
  it('ends with Other and offers Not set only when there is a value to clear', () => {
    expect(buildRows([{ value: 'Elf' }], '', false).rows.map((r) => r.kind)).toEqual(['option', 'other']);
    expect(buildRows([{ value: 'Elf' }], '', true).rows.map((r) => r.kind)).toEqual(['empty', 'option', 'other']);
    expect(buildRows([{ value: 'Elf' }], 'el', true).rows.map((r) => r.kind)).toEqual(['option', 'other']);
  });
  it('caps long lists and counts what is hidden', () => {
    const { rows, hidden } = buildRows(opts, '', false);
    expect(rows).toHaveLength(101);
    expect(hidden).toBe(30);
    expect(buildRows(opts, '12', false).hidden).toBe(0);
  });
  it('still offers Other when nothing matches', () => {
    expect(buildRows(opts, 'zzz', false).rows).toEqual([{ kind: 'other' }]);
  });
});

describe('moveActive and firstActive', () => {
  it('wraps around', () => {
    expect(moveActive(-1, 3, 'ArrowDown')).toBe(0);
    expect(moveActive(2, 3, 'ArrowDown')).toBe(0);
    expect(moveActive(0, 3, 'ArrowUp')).toBe(2);
    expect(moveActive(-1, 3, 'ArrowUp')).toBe(2);
    expect(moveActive(1, 3, 'Home')).toBe(0);
    expect(moveActive(1, 3, 'End')).toBe(2);
    expect(moveActive(0, 0, 'ArrowDown')).toBe(-1);
  });
  it('highlights the first match of a search, or Other when there is none', () => {
    expect(firstActive(buildRows([{ value: 'Elf' }], 'el', false).rows, 'el')).toBe(0);
    expect(firstActive(buildRows([{ value: 'Elf' }], 'zz', false).rows, 'zz')).toBe(0);
    expect(firstActive(buildRows([{ value: 'Elf' }], '', false).rows, '')).toBe(-1);
  });
});

describe('alignmentOptions', () => {
  it('lists the nine alignments', () => {
    const out = alignmentOptions().map((o) => o.value);
    expect(out).toHaveLength(9);
    expect(out[0]).toBe('Lawful Good');
    expect(out[8]).toBe('Chaotic Evil');
  });
});

describe('allowedPackIds with game master packs', () => {
  it('keeps a pack for game masters without a campaign link', () => {
    const packs = [
      { id: 'a', name: 'A', edition: '2024', visibility: 'dms' },
      { id: 'b', name: 'B', edition: '2024', visibility: 'private' },
    ];
    expect([...allowedPackIds(packs, [], true)]).toEqual(['a']);
    expect([...allowedPackIds(packs, [], false)]).toEqual(['a']);
  });
});

describe('creator pick categories', () => {
  it('are all released to players in packs for game masters', () => {
    for (const c of CREATOR_PICK_CATEGORIES) expect(PLAYER_ENTRY_CATEGORIES).toContain(c);
  });

  it('a player sees the options of a dms pack, deduped against a public pack', () => {
    const packs = [
      { id: 'srd', name: 'SRD', edition: '2024', visibility: 'public' },
      { id: 'book', name: 'Book', edition: '2014', visibility: 'dms' },
    ];
    const allowed = allowedPackIds(packs, [], false);
    const rows = [
      { name: 'Elf', edition: '2024', pack_id: 'srd' },
      { name: 'Aasimar', edition: '2014', pack_id: 'book' },
    ];
    expect(buildOptions(rows, packs, allowed).map((o) => o.value)).toEqual(['Aasimar', 'Elf']);
  });
});
