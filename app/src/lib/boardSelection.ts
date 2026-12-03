/**
 * Pure logic for the board editing basics: selecting several tokens, moving them together,
 * copy and paste, and undo of the last move. No React and no database in here.
 */
import type { TokenRow } from '@/lib/types';

export type Cell = { col: number; row: number };
export type Grid = { cols: number; rows: number };
export type SelectionBox = { x0: number; y0: number; x1: number; y1: number };

/** Shift-click: adds the id to the selection, or removes it when it is already in. */
export function toggleSelected(ids: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(ids);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** A plain click selects only that token. */
export function selectOnly(id: string | null): Set<string> {
  return id ? new Set([id]) : new Set();
}

/** Drops ids of tokens that no longer exist (deleted, or gone from this map). Returns the same set when nothing changed. */
export function pruneSelection(ids: ReadonlySet<string>, existing: readonly { id: string }[]): ReadonlySet<string> {
  const live = new Set(existing.map((t) => t.id));
  const next = new Set<string>();
  ids.forEach((id) => {
    if (live.has(id)) next.add(id);
  });
  return next.size === ids.size ? ids : next;
}

/** The corners of a drag in any direction, as a normalised box in board pixels. */
export function normalizeBox(a: { x: number; y: number }, b: { x: number; y: number }): SelectionBox {
  return { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) };
}

/** True when the drag is long enough to be a rectangle and not a click. */
export function isBoxDrag(box: SelectionBox, minPx: number): boolean {
  return box.x1 - box.x0 >= minPx || box.y1 - box.y0 >= minPx;
}

/**
 * Ids of the tokens whose cell area touches the rectangle. Board pixels; a token covers
 * size_cells cells (a Tiny one still covers one) starting at its cell.
 */
export function tokensInBox(
  tokens: readonly Pick<TokenRow, 'id' | 'grid_col' | 'grid_row' | 'size_cells'>[],
  box: SelectionBox,
  cell: { size: number; offsetX: number; offsetY: number },
): string[] {
  return tokens
    .filter((t) => {
      const span = Math.max(1, t.size_cells) * cell.size;
      const left = cell.offsetX + t.grid_col * cell.size;
      const top = cell.offsetY + t.grid_row * cell.size;
      return left < box.x1 && left + span > box.x0 && top < box.y1 && top + span > box.y0;
    })
    .map((t) => t.id);
}

/**
 * Shrinks a wanted shift so that every token stays inside the grid. The group keeps its shape:
 * the same shift applies to all of them, it is only cut short at the edge.
 */
export function clampDelta(cells: readonly (Cell & { span?: number })[], delta: Cell, grid: Grid): Cell {
  if (cells.length === 0 || grid.cols <= 0 || grid.rows <= 0) return { col: 0, row: 0 };
  let minC = Infinity;
  let maxC = -Infinity;
  let minR = Infinity;
  let maxR = -Infinity;
  for (const c of cells) {
    const span = Math.max(1, Math.ceil(c.span ?? 1));
    minC = Math.min(minC, c.col);
    maxC = Math.max(maxC, c.col + span - 1);
    minR = Math.min(minR, c.row);
    maxR = Math.max(maxR, c.row + span - 1);
  }
  return {
    col: Math.min(Math.max(delta.col, -minC), grid.cols - 1 - maxC),
    row: Math.min(Math.max(delta.row, -minR), grid.rows - 1 - maxR),
  };
}

export type GroupMember = { id: string; from: Cell; span: number };

/** New cells for a group dragged by `delta` (this clamps it to the grid). */
export function groupMoveTargets(
  members: readonly GroupMember[],
  delta: Cell,
  grid: Grid,
): { id: string; col: number; row: number }[] {
  const d = clampDelta(members.map((m) => ({ ...m.from, span: m.span })), delta, grid);
  return members.map((m) => ({ id: m.id, col: m.from.col + d.col, row: m.from.row + d.row }));
}

/** What a pasted token copies. Everything else (id, times, creator, map, campaign) is set fresh. */
export type ClipboardToken = Omit<TokenRow, 'id' | 'created_at' | 'updated_at' | 'created_by' | 'map_id' | 'campaign_id'>;

export function toClipboard(tokens: readonly TokenRow[]): ClipboardToken[] {
  return tokens.map((t) => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { id, created_at, updated_at, created_by, map_id, campaign_id, ...rest } = t;
    return rest;
  });
}

/**
 * Cells for a paste: the group shifted by `step` cells right and down (1 for the first paste,
 * 2 for the second, so repeated pastes do not stack), clamped so it stays on the grid.
 */
export function pasteTargets(clip: readonly ClipboardToken[], step: number, grid: Grid): Cell[] {
  const d = clampDelta(
    clip.map((c) => ({ col: c.grid_col, row: c.grid_row, span: c.size_cells })),
    { col: step, row: step },
    grid,
  );
  return clip.map((c) => ({ col: c.grid_col + d.col, row: c.grid_row + d.row }));
}

// --- undo of the last token move ---------------------------------------------------------------

export type MoveEntry = { id: string; from: Cell; to: Cell };
export type UndoMove = { userId: string; moves: MoveEntry[] };

/** One level: a new move replaces the previous one. Empty moves are ignored. */
export function recordMove(prev: UndoMove | null, userId: string, moves: readonly MoveEntry[]): UndoMove | null {
  return moves.length === 0 ? prev : { userId, moves: [...moves] };
}

export type UndoPlan =
  | { ok: true; moves: { id: string; col: number; row: number }[] }
  | { ok: false; reason: 'nothing' | 'moved-since' | 'not-yours' };

/**
 * What undoing would do. Only the person who made the move may undo it, and only while every token
 * still stands where that move left it (otherwise someone else moved it since and we leave it alone).
 */
export function planUndo(
  entry: UndoMove | null,
  userId: string,
  tokens: readonly Pick<TokenRow, 'id' | 'grid_col' | 'grid_row'>[],
): UndoPlan {
  if (!entry || entry.moves.length === 0) return { ok: false, reason: 'nothing' };
  if (entry.userId !== userId) return { ok: false, reason: 'not-yours' };
  const byId = new Map(tokens.map((t) => [t.id, t]));
  for (const m of entry.moves) {
    const t = byId.get(m.id);
    if (!t || t.grid_col !== m.to.col || t.grid_row !== m.to.row) return { ok: false, reason: 'moved-since' };
  }
  return { ok: true, moves: entry.moves.map((m) => ({ id: m.id, col: m.from.col, row: m.from.row })) };
}

export type BoardKey = 'copy' | 'paste' | 'undo' | 'delete';

/** Keyboard shortcut of the board, or null. Typing in a field never triggers one. */
export function boardShortcut(e: {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  target: { tagName?: string; isContentEditable?: boolean } | null;
}): BoardKey | null {
  const tag = e.target?.tagName?.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return null;
  if (e.altKey) return null;
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  if (mod && !e.shiftKey) {
    if (k === 'c') return 'copy';
    if (k === 'v') return 'paste';
    if (k === 'z') return 'undo';
    return null;
  }
  if (!mod && !e.shiftKey && e.key === 'Delete') return 'delete';
  return null;
}
