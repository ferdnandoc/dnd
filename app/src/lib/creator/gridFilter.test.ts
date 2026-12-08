import { describe, expect, it } from 'vitest';
import type { PickOption } from '../characterOptions';
import { BOOKS_PREF_KEY, booksIn, filterGrid, parseBooksPref } from './gridFilter';

const options: PickOption[] = [
  { value: 'Elf', source: 'XPHB' },
  { value: 'Sea Elf', source: 'MPMM' },
  { value: 'Human', source: 'XPHB' },
  { value: 'Homebrew', source: undefined },
  { value: 'Tiefling', source: 'MPMM' },
];

describe('booksIn', () => {
  it('lists the codes present, sorted by short name, skipping options without a source', () => {
    expect(booksIn(options)).toEqual(['MPMM', 'XPHB']);
  });
});

describe('filterGrid', () => {
  it('keeps everything when no book is chosen and the query is empty', () => {
    expect(filterGrid(options, { query: '', books: [] })).toHaveLength(5);
  });

  it('keeps only the chosen books and drops options without a source', () => {
    const r = filterGrid(options, { query: '', books: ['MPMM'] });
    expect(r.map((o) => o.value)).toEqual(['Sea Elf', 'Tiefling']);
  });

  it('matches the query on the name, ignoring case and accents', () => {
    expect(filterGrid(options, { query: 'ELF', books: [] }).map((o) => o.value)).toEqual(['Elf', 'Sea Elf']);
    expect(filterGrid([{ value: 'Eldrich', source: 'XPHB' }], { query: 'éldr', books: [] })).toHaveLength(1);
  });

  it('combines the book filter and the query', () => {
    expect(filterGrid(options, { query: 'elf', books: ['MPMM'] }).map((o) => o.value)).toEqual(['Sea Elf']);
  });
});

describe('parseBooksPref', () => {
  it('has a stable storage key', () => {
    expect(BOOKS_PREF_KEY).toBe('creator:books');
  });

  it('drops codes that are no longer available', () => {
    expect(parseBooksPref('["XPHB","GONE"]', ['XPHB'])).toEqual(['XPHB']);
  });

  it('returns an empty list for null, invalid JSON or a non-array', () => {
    expect(parseBooksPref(null, ['XPHB'])).toEqual([]);
    expect(parseBooksPref('nope', ['XPHB'])).toEqual([]);
    expect(parseBooksPref('{"a":1}', ['XPHB'])).toEqual([]);
  });
});
