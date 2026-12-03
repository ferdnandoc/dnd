import { describe, expect, it } from 'vitest';
import {
  boardShortcut,
  clampDelta,
  groupMoveTargets,
  isBoxDrag,
  normalizeBox,
  pasteTargets,
  planUndo,
  pruneSelection,
  recordMove,
  selectOnly,
  toClipboard,
  toggleSelected,
  tokensInBox,
} from './boardSelection';
import type { TokenRow } from './types';

const cell = { size: 50, offsetX: 10, offsetY: 20 };
const tok = (id: string, col: number, row: number, size = 1) => ({ id, grid_col: col, grid_row: row, size_cells: size });

describe('selection sets', () => {
  it('toggles without changing the input', () => {
    const a = new Set(['x']);
    const b = toggleSelected(a, 'y');
    expect([...b].sort()).toEqual(['x', 'y']);
    expect([...a]).toEqual(['x']);
    expect([...toggleSelected(b, 'x')]).toEqual(['y']);
  });
  it('selectOnly', () => {
    expect([...selectOnly('a')]).toEqual(['a']);
    expect(selectOnly(null).size).toBe(0);
  });
  it('prunes ids that are gone and keeps the same set when nothing changed', () => {
    const s = new Set(['a', 'b']);
    expect([...pruneSelection(s, [{ id: 'a' }])]).toEqual(['a']);
    expect(pruneSelection(s, [{ id: 'a' }, { id: 'b' }])).toBe(s);
  });
});

describe('rectangle hit test', () => {
  const ts = [tok('a', 0, 0), tok('b', 2, 0), tok('c', 5, 5), tok('big', 8, 8, 2)];
  it('normalises any drag direction', () => {
    expect(normalizeBox({ x: 100, y: 90 }, { x: 10, y: 20 })).toEqual({ x0: 10, y0: 20, x1: 100, y1: 90 });
  });
  it('picks tokens touching the box', () => {
    const box = normalizeBox({ x: 0, y: 0 }, { x: 125, y: 60 });
    expect(tokensInBox(ts, box, cell)).toEqual(['a', 'b']);
  });
  it('a box that only touches an edge does not select', () => {
    expect(tokensInBox(ts, { x0: 0, y0: 0, x1: 10, y1: 200 }, cell)).toEqual([]);
  });
  it('counts a multi cell token by its whole area', () => {
    // big spans x 410..510, y 420..520
    expect(tokensInBox(ts, { x0: 500, y0: 510, x1: 505, y1: 515 }, cell)).toEqual(['big']);
  });
  it('tells a click from a drag', () => {
    expect(isBoxDrag(normalizeBox({ x: 0, y: 0 }, { x: 2, y: 3 }), 6)).toBe(false);
    expect(isBoxDrag(normalizeBox({ x: 0, y: 0 }, { x: 8, y: 3 }), 6)).toBe(true);
  });
});

describe('group move and clamping', () => {
  const grid = { cols: 10, rows: 8 };
  it('keeps the shape when the group hits an edge', () => {
    const members = [
      { id: 'a', from: { col: 1, row: 1 }, span: 1 },
      { id: 'b', from: { col: 4, row: 2 }, span: 1 },
    ];
    expect(groupMoveTargets(members, { col: 10, row: 0 }, grid)).toEqual([
      { id: 'a', col: 6, row: 1 },
      { id: 'b', col: 9, row: 2 },
    ]);
    expect(groupMoveTargets(members, { col: -5, row: -5 }, grid)).toEqual([
      { id: 'a', col: 0, row: 0 },
      { id: 'b', col: 3, row: 1 },
    ]);
  });
  it('uses the token size at the far edge', () => {
    expect(clampDelta([{ col: 0, row: 0, span: 2 }], { col: 20, row: 0 }, grid)).toEqual({ col: 8, row: 0 });
  });
  it('is a no-op on an empty grid', () => {
    expect(clampDelta([{ col: 0, row: 0 }], { col: 1, row: 1 }, { cols: 0, rows: 0 })).toEqual({ col: 0, row: 0 });
  });
});

describe('copy and paste', () => {
  const row = (over: Partial<TokenRow>) =>
    ({ id: 'i', created_at: 'x', updated_at: 'y', created_by: 'u', map_id: 'm', campaign_id: 'c', label: 'Orc', grid_col: 3, grid_row: 3, size_cells: 1, ...over }) as TokenRow;
  it('drops identity columns', () => {
    const [c] = toClipboard([row({})]);
    expect(c).not.toHaveProperty('id');
    expect(c).not.toHaveProperty('created_by');
    expect(c).not.toHaveProperty('map_id');
    expect(c.label).toBe('Orc');
  });
  it('offsets by one cell, then more on repeat', () => {
    const clip = toClipboard([row({}), row({ grid_col: 5, grid_row: 3 })]);
    expect(pasteTargets(clip, 1, { cols: 10, rows: 10 })).toEqual([{ col: 4, row: 4 }, { col: 6, row: 4 }]);
    expect(pasteTargets(clip, 2, { cols: 10, rows: 10 })).toEqual([{ col: 5, row: 5 }, { col: 7, row: 5 }]);
  });
  it('clamps to the grid keeping the shape', () => {
    const clip = toClipboard([row({ grid_col: 9, grid_row: 9 }), row({ grid_col: 8, grid_row: 9 })]);
    expect(pasteTargets(clip, 1, { cols: 10, rows: 10 })).toEqual([{ col: 9, row: 9 }, { col: 8, row: 9 }]);
  });
});

describe('undo of the last move', () => {
  const moves = [{ id: 'a', from: { col: 1, row: 1 }, to: { col: 2, row: 2 } }];
  it('records one level and replaces it', () => {
    const first = recordMove(null, 'u1', moves);
    expect(first?.moves).toHaveLength(1);
    const second = recordMove(first, 'u1', [{ id: 'b', from: { col: 0, row: 0 }, to: { col: 1, row: 0 } }]);
    expect(second?.moves[0].id).toBe('b');
    expect(recordMove(first, 'u1', [])).toBe(first);
  });
  it('plans a restore when nothing changed since', () => {
    const e = recordMove(null, 'u1', moves);
    expect(planUndo(e, 'u1', [tok('a', 2, 2)])).toEqual({ ok: true, moves: [{ id: 'a', col: 1, row: 1 }] });
  });
  it('refuses for another person, after another move, or with nothing', () => {
    const e = recordMove(null, 'u1', moves);
    expect(planUndo(e, 'u2', [tok('a', 2, 2)])).toEqual({ ok: false, reason: 'not-yours' });
    expect(planUndo(e, 'u1', [tok('a', 5, 5)])).toEqual({ ok: false, reason: 'moved-since' });
    expect(planUndo(e, 'u1', [])).toEqual({ ok: false, reason: 'moved-since' });
    expect(planUndo(null, 'u1', [])).toEqual({ ok: false, reason: 'nothing' });
  });
});

describe('boardShortcut', () => {
  const base = { shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'DIV' } };
  it('maps keys', () => {
    expect(boardShortcut({ ...base, key: 'c', ctrlKey: true })).toBe('copy');
    expect(boardShortcut({ ...base, key: 'V', metaKey: true })).toBe('paste');
    expect(boardShortcut({ ...base, key: 'z', ctrlKey: true })).toBe('undo');
    expect(boardShortcut({ ...base, key: 'Delete' })).toBe('delete');
  });
  it('ignores typing in fields and other combos', () => {
    expect(boardShortcut({ ...base, key: 'Delete', target: { tagName: 'INPUT' } })).toBeNull();
    expect(boardShortcut({ ...base, key: 'z', ctrlKey: true, target: { tagName: 'textarea' } })).toBeNull();
    expect(boardShortcut({ ...base, key: 'z', ctrlKey: true, shiftKey: true })).toBeNull();
    expect(boardShortcut({ ...base, key: 'x', ctrlKey: true })).toBeNull();
  });
});
