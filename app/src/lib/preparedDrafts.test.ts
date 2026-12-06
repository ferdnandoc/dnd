import { describe, expect, it } from 'vitest';
import {
  checkDraftName,
  countBySlug,
  draftSaveError,
  duplicateName,
  parseDraftEntries,
  reconcileEntries,
  reorderDrafts,
  type DraftEntry,
} from './preparedDrafts';

const goblin = { slug: 'goblin', name: 'Goblin', size: 'small', quantity: 2 };
const base = { origin: { col: 2, row: 2 }, gridCols: 10, gridRows: 10, occupied: [] as { col: number; row: number; sizeCells: number }[] };

describe('parseDraftEntries', () => {
  it('keeps valid items and drops malformed ones', () => {
    const raw = [
      { monster_slug: 'goblin', label: 'Goblin 1', grid_col: 1, grid_row: 2 },
      { monster_slug: 'goblin', label: 'Bad', grid_col: -1, grid_row: 2 },
      { monster_slug: 'goblin', label: 'Frac', grid_col: 1.5, grid_row: 2 },
      { label: 'No slug', grid_col: 1, grid_row: 1 },
      null,
      'x',
    ];
    expect(parseDraftEntries(raw)).toEqual([{ monster_slug: 'goblin', label: 'Goblin 1', grid_col: 1, grid_row: 2 }]);
  });
  it('returns an empty list for a non array', () => {
    expect(parseDraftEntries({})).toEqual([]);
    expect(parseDraftEntries(null)).toEqual([]);
  });
});

describe('countBySlug', () => {
  it('groups by monster in order of first appearance', () => {
    const e = (slug: string): DraftEntry => ({ monster_slug: slug, label: slug, grid_col: 0, grid_row: 0 });
    expect(countBySlug([e('a'), e('b'), e('a')])).toEqual([
      { slug: 'a', quantity: 2 },
      { slug: 'b', quantity: 1 },
    ]);
  });
});

describe('reconcileEntries', () => {
  it('places new monsters with numbered labels on free cells', () => {
    const r = reconcileEntries({ ...base, current: [], wanted: [goblin], keepPositions: true });
    expect(r.shortfall).toBe(0);
    expect(r.entries.map((e) => e.label)).toEqual(['Goblin 1', 'Goblin 2']);
    const cells = new Set(r.entries.map((e) => `${e.grid_col},${e.grid_row}`));
    expect(cells.size).toBe(2);
  });
  it('keeps the position and label of existing entries and adds only the missing', () => {
    const current: DraftEntry[] = [{ monster_slug: 'goblin', label: 'Goblin 7', grid_col: 8, grid_row: 8 }];
    const r = reconcileEntries({ ...base, current, wanted: [goblin], keepPositions: true });
    expect(r.entries[0]).toEqual(current[0]);
    expect(r.entries).toHaveLength(2);
    expect(r.entries[1].label).toBe('Goblin 8');
  });
  it('drops the extra entries when the quantity goes down', () => {
    const current: DraftEntry[] = [
      { monster_slug: 'goblin', label: 'Goblin 1', grid_col: 1, grid_row: 1 },
      { monster_slug: 'goblin', label: 'Goblin 2', grid_col: 2, grid_row: 1 },
    ];
    const r = reconcileEntries({ ...base, current, wanted: [{ ...goblin, quantity: 1 }], keepPositions: true });
    expect(r.entries).toEqual([current[0]]);
  });
  it('places everything again when positions are not kept', () => {
    const current: DraftEntry[] = [{ monster_slug: 'goblin', label: 'Goblin 1', grid_col: 9, grid_row: 9 }];
    const r = reconcileEntries({ ...base, current, wanted: [{ ...goblin, quantity: 1 }], keepPositions: false });
    expect(r.entries[0]).toMatchObject({ label: 'Goblin 1', grid_col: 2, grid_row: 2 });
  });
  it('avoids cells occupied by other tokens', () => {
    const r = reconcileEntries({
      ...base,
      occupied: [{ col: 2, row: 2, sizeCells: 1 }],
      current: [],
      wanted: [{ ...goblin, quantity: 1 }],
      keepPositions: true,
    });
    expect(r.entries[0]).not.toMatchObject({ grid_col: 2, grid_row: 2 });
  });
  it('reports a shortfall when the grid has no room', () => {
    const r = reconcileEntries({ ...base, gridCols: 1, gridRows: 1, current: [], wanted: [goblin], keepPositions: true });
    expect(r.entries).toHaveLength(1);
    expect(r.shortfall).toBe(1);
  });
  it('uses a footprint for large monsters', () => {
    const owl = { slug: 'owlbear', name: 'Owlbear', size: 'large', quantity: 2 };
    const r = reconcileEntries({ ...base, current: [], wanted: [owl], keepPositions: true });
    const [a, b] = r.entries;
    const overlap = Math.abs(a.grid_col - b.grid_col) < 2 && Math.abs(a.grid_row - b.grid_row) < 2;
    expect(overlap).toBe(false);
  });
});

describe('duplicateName', () => {
  it('adds and increments a copy suffix', () => {
    expect(duplicateName('Ambush', ['Ambush'])).toBe('Ambush (copy)');
    expect(duplicateName('Ambush', ['Ambush', 'Ambush (copy)'])).toBe('Ambush (copy 2)');
    expect(duplicateName('Ambush (copy)', ['Ambush', 'Ambush (copy)'])).toBe('Ambush (copy 2)');
  });
  it('never exceeds 80 characters', () => {
    expect(duplicateName('x'.repeat(80), []).length).toBeLessThanOrEqual(80);
  });
});

describe('reorderDrafts', () => {
  it('swaps with the neighbour and renumbers from 0', () => {
    expect(reorderDrafts(['a', 'b', 'c'], 'c', -1)).toEqual([
      { id: 'a', sort_order: 0 },
      { id: 'c', sort_order: 1 },
      { id: 'b', sort_order: 2 },
    ]);
  });
  it('does nothing at the ends', () => {
    expect(reorderDrafts(['a', 'b'], 'a', -1).map((r) => r.id)).toEqual(['a', 'b']);
    expect(reorderDrafts(['a', 'b'], 'b', 1).map((r) => r.id)).toEqual(['a', 'b']);
  });
});

describe('checkDraftName and draftSaveError', () => {
  it('trims and validates the name', () => {
    expect(checkDraftName('  Cave ')).toEqual({ ok: true, name: 'Cave' });
    expect(checkDraftName('   ').ok).toBe(false);
    expect(checkDraftName('x'.repeat(81)).ok).toBe(false);
  });
  it('maps database errors to short messages', () => {
    expect(draftSaveError('unknown monster owlbear')).toMatch(/not available/);
    expect(draftSaveError('map must belong to the campaign')).toMatch(/another campaign/);
    expect(draftSaveError('weird')).toMatch(/Could not save/);
  });
});
