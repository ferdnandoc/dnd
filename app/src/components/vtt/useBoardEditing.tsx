'use client';

import { useCallback, useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { MapRow, TokenRow } from '@/lib/types';
import { ConfirmInline } from '@/components/ui/ConfirmInline';
import { deleteTokenRow } from '@/lib/tokenActions';
import {
  boardShortcut,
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
  type ClipboardToken,
  type GroupMember,
  type MoveEntry,
  type SelectionBox,
  type UndoMove,
} from '@/lib/boardSelection';

type Pt = { x: number; y: number };
type Cell = { col: number; row: number };

export type BoardEditing = {
  isSelected: (id: string) => boolean;
  /** Click on a token: shift toggles it in the selection, a plain click selects only it. */
  onTokenClick: (id: string, e: { shiftKey: boolean }) => void;
  /** Shift + drag on empty board starts a selection rectangle. Returns true when it took the pointer. */
  beginMarquee: (e: React.PointerEvent, allowed: boolean) => boolean;
  /** Pointer went down on a token: starts a group drag when it is part of a selection of several (game master only). */
  beginGroup: (token: TokenRow) => void;
  /** Pointer moved to this cell while dragging. Returns true when a group drag handled it. */
  moveGroup: (cell: Cell) => boolean;
  /** Pointer released on this cell. Returns true when a group drag handled it (saved or put back). */
  dropGroup: (cell: Cell) => Promise<boolean>;
  cancelGroup: () => void;
  /** Remember a saved single move so Ctrl+Z can take it back. */
  recordMove: (moves: MoveEntry[]) => void;
  /** Drawn inside the board layer (the rectangle). */
  overlay: ReactNode;
  /** Drawn over the map, outside the zoomed layer. */
  status: ReactNode;
};

/**
 * Board editing basics: several selected tokens, moving them together, copy and paste,
 * undo of the last move and Delete. Pure rules are in lib/boardSelection.ts. Group moves,
 * paste and delete are for the game master only, so they never need the move approval flow;
 * a move that needs approval is never recorded for undo and undo refuses to bypass it.
 */
export function useBoardEditing({
  supabase,
  map,
  tokens,
  visibleTokens,
  setTokens,
  isDm,
  userId,
  gridDims,
  selectedId,
  onSelect,
  needsApproval,
  onTokenMoved,
  setNotice,
  pointFromClient,
  busy,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>;
  map: MapRow;
  tokens: TokenRow[];
  visibleTokens: TokenRow[];
  setTokens: Dispatch<SetStateAction<TokenRow[]>>;
  isDm: boolean;
  userId: string;
  gridDims: { cols: number; rows: number };
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  needsApproval: (token: TokenRow) => boolean;
  onTokenMoved?: () => void;
  setNotice: (text: string | null) => void;
  pointFromClient: (e: { clientX: number; clientY: number }) => Pt;
  /** True while a token drag or a board tool is in progress: shortcuts wait. */
  busy: boolean;
}): BoardEditing {
  const [ids, setIds] = useState<ReadonlySet<string>>(() => selectOnly(selectedId));
  const [marquee, setMarquee] = useState<{ start: Pt; current: Pt } | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const clipboardRef = useRef<ClipboardToken[]>([]);
  const pasteCountRef = useRef(0);
  const undoRef = useRef<UndoMove | null>(null);
  const groupRef = useRef<{ members: GroupMember[]; draggedFrom: Cell; draggedId: string } | null>(null);

  // The page's own selectedId stays the one the side panel shows. A selection made elsewhere
  // (a plain click, the roster) replaces the set; clearing it clears the set.
  useEffect(() => {
    setIds((prev) => (selectedId === null ? (prev.size ? new Set() : prev) : prev.has(selectedId) ? prev : selectOnly(selectedId)));
  }, [selectedId]);
  useEffect(() => {
    setIds((prev) => pruneSelection(prev, tokens));
  }, [tokens]);
  // A new map starts clean.
  useEffect(() => {
    undoRef.current = null;
    clipboardRef.current = [];
    setIds(new Set());
  }, [map.id]);

  const latest = useRef({ tokens, visibleTokens, ids, gridDims, map, isDm, userId });
  latest.current = { tokens, visibleTokens, ids, gridDims, map, isDm, userId };

  const flash = useCallback((text: string) => {
    setInfo(text);
    window.setTimeout(() => setInfo((cur) => (cur === text ? null : cur)), 2500);
  }, []);

  const apply = useCallback(
    (next: ReadonlySet<string>, primary?: string | null) => {
      setIds(next);
      const first = primary !== undefined ? primary : (next.values().next().value ?? null);
      onSelect(first);
    },
    [onSelect],
  );

  const onTokenClick = (id: string, e: { shiftKey: boolean }) => {
    if (e.shiftKey) {
      const next = toggleSelected(ids, id);
      apply(next, next.has(id) ? id : (next.values().next().value ?? null));
    } else {
      apply(selectOnly(id), id);
    }
  };

  // --- rectangle ------------------------------------------------------------------------------

  const beginMarquee = (e: React.PointerEvent, allowed: boolean) => {
    if (!allowed || !e.shiftKey || e.pointerType !== 'mouse' || e.button !== 0) return false;
    const start = pointFromClient(e);
    let current = start;
    setMarquee({ start, current });
    const move = (ev: PointerEvent) => {
      current = pointFromClient(ev);
      setMarquee({ start, current });
    };
    const finish = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      setMarquee(null);
      if (ev.type === 'pointercancel') return;
      const box = normalizeBox(start, pointFromClient(ev));
      if (!isBoxDrag(box, 6)) return;
      const l = latest.current;
      const hits = tokensInBox(l.visibleTokens, box, {
        size: l.map.grid_cell_size_px,
        offsetX: l.map.grid_offset_x_px,
        offsetY: l.map.grid_offset_y_px,
      });
      if (hits.length === 0) return;
      const next = new Set(l.ids);
      hits.forEach((h) => next.add(h));
      apply(next, hits[0]);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    return true;
  };

  // --- group move -----------------------------------------------------------------------------

  const beginGroup = (token: TokenRow) => {
    groupRef.current = null;
    if (!isDm || ids.size < 2 || !ids.has(token.id)) return;
    const members: GroupMember[] = tokens
      .filter((t) => ids.has(t.id))
      .map((t) => ({ id: t.id, from: { col: t.grid_col, row: t.grid_row }, span: t.size_cells }));
    if (members.length < 2) return;
    groupRef.current = { members, draggedFrom: { col: token.grid_col, row: token.grid_row }, draggedId: token.id };
  };

  const targetsFor = (g: NonNullable<typeof groupRef.current>, cell: Cell) =>
    groupMoveTargets(g.members, { col: cell.col - g.draggedFrom.col, row: cell.row - g.draggedFrom.row }, latest.current.gridDims);

  const moveGroup = (cell: Cell) => {
    const g = groupRef.current;
    if (!g) return false;
    const targets = new Map(targetsFor(g, cell).map((t) => [t.id, t]));
    setTokens((prev) => prev.map((t) => (targets.has(t.id) ? { ...t, grid_col: targets.get(t.id)!.col, grid_row: targets.get(t.id)!.row } : t)));
    return true;
  };

  const putBack = (members: readonly GroupMember[]) => {
    const back = new Map(members.map((m) => [m.id, m.from]));
    setTokens((prev) => prev.map((t) => (back.has(t.id) ? { ...t, grid_col: back.get(t.id)!.col, grid_row: back.get(t.id)!.row } : t)));
  };

  const cancelGroup = () => {
    const g = groupRef.current;
    groupRef.current = null;
    if (g) putBack(g.members);
  };

  const dropGroup = async (cell: Cell) => {
    const g = groupRef.current;
    if (!g) return false;
    groupRef.current = null;
    const targets = targetsFor(g, cell);
    const moved = targets.filter((t) => {
      const m = g.members.find((x) => x.id === t.id)!;
      return m.from.col !== t.col || m.from.row !== t.row;
    });
    if (moved.length === 0) {
      putBack(g.members);
      return true;
    }
    const results = await Promise.all(
      moved.map(async (t) => {
        // select() so a write the database refused (0 rows, no error) is not taken for a move.
        const { data, error } = await supabase.from('tokens').update({ grid_col: t.col, grid_row: t.row }).eq('id', t.id).select('id');
        return !error && !!data && data.length > 0;
      }),
    );
    const failed = g.members.filter((m) => moved.some((t, i) => t.id === m.id && !results[i]));
    if (failed.length > 0) {
      putBack(failed);
      setNotice('Could not move all the tokens.');
    }
    const okMoves: MoveEntry[] = moved
      .filter((_, i) => results[i])
      .map((t) => ({ id: t.id, from: g.members.find((x) => x.id === t.id)!.from, to: { col: t.col, row: t.row } }));
    if (okMoves.length > 0) {
      undoRef.current = recordMove(undoRef.current, userId, okMoves);
      onTokenMoved?.();
    }
    return true;
  };

  const record = (moves: MoveEntry[]) => {
    undoRef.current = recordMove(undoRef.current, userId, moves);
  };

  // --- keyboard actions -----------------------------------------------------------------------

  const undo = async () => {
    const l = latest.current;
    const plan = planUndo(undoRef.current, l.userId, l.tokens);
    if (!plan.ok) {
      if (plan.reason === 'moved-since') {
        undoRef.current = null;
        setNotice('Cannot undo: a token has moved since.');
      }
      return;
    }
    const byId = new Map(l.tokens.map((t) => [t.id, t]));
    if (plan.moves.some((m) => byId.get(m.id) && needsApproval(byId.get(m.id)!))) {
      setNotice('Undo of this move needs the game master. Ask for the move again instead.');
      return;
    }
    undoRef.current = null;
    const back = new Map(plan.moves.map((m) => [m.id, m]));
    const before = new Map(plan.moves.map((m) => [m.id, byId.get(m.id)!]));
    setTokens((prev) => prev.map((t) => (back.has(t.id) ? { ...t, grid_col: back.get(t.id)!.col, grid_row: back.get(t.id)!.row } : t)));
    const results = await Promise.all(
      plan.moves.map(async (m) => {
        const { data, error } = await supabase.from('tokens').update({ grid_col: m.col, grid_row: m.row }).eq('id', m.id).select('id');
        return !error && !!data && data.length > 0;
      }),
    );
    const failed = plan.moves.filter((_, i) => !results[i]);
    if (failed.length > 0) {
      setTokens((prev) =>
        prev.map((t) => (failed.some((f) => f.id === t.id) ? { ...t, grid_col: before.get(t.id)!.grid_col, grid_row: before.get(t.id)!.grid_row } : t)),
      );
      setNotice('Could not undo the move.');
    }
    if (failed.length < plan.moves.length) onTokenMoved?.();
  };

  const copy = () => {
    const l = latest.current;
    if (!l.isDm) return;
    const picked = l.tokens.filter((t) => l.ids.has(t.id));
    if (picked.length === 0) return;
    clipboardRef.current = toClipboard(picked);
    pasteCountRef.current = 0;
    flash(`Copied ${picked.length} ${picked.length === 1 ? 'token' : 'tokens'}`);
  };

  const paste = async () => {
    const l = latest.current;
    const clip = clipboardRef.current;
    if (!l.isDm || clip.length === 0 || l.gridDims.cols <= 0) return;
    pasteCountRef.current += 1;
    const cells = pasteTargets(clip, pasteCountRef.current, l.gridDims);
    const rows = clip.map((c, i) => ({
      ...c,
      map_id: l.map.id,
      campaign_id: l.map.campaign_id,
      created_by: l.userId,
      grid_col: cells[i].col,
      grid_row: cells[i].row,
    }));
    const { data, error } = await supabase.from('tokens').insert(rows as never).select('*');
    if (error || !data) {
      setNotice('Could not paste the tokens.');
      return;
    }
    const created = data as unknown as TokenRow[];
    setTokens((prev) => [...prev, ...created.filter((c) => !prev.some((t) => t.id === c.id))]);
    apply(new Set(created.map((c) => c.id)), created[0]?.id ?? null);
    onTokenMoved?.();
  };

  const remove = async () => {
    const l = latest.current;
    if (!l.isDm) return;
    const picked = l.tokens.filter((t) => l.ids.has(t.id));
    if (picked.length === 0) return;
    const what = picked.length === 1 ? `"${picked[0].label}"` : `${picked.length} tokens`;
    setConfirmDelete(`Delete ${what} from the map?`);
  };

  const doRemove = async () => {
    setConfirmDelete(null);
    const l = latest.current;
    if (!l.isDm) return;
    const picked = l.tokens.filter((t) => l.ids.has(t.id));
    if (picked.length === 0) return;
    const results = await Promise.all(picked.map(async (t) => ({ id: t.id, error: (await deleteTokenRow(supabase as never, t.id)).error })));
    const gone = new Set(results.filter((r) => !r.error).map((r) => r.id));
    if (gone.size > 0) {
      setTokens((prev) => prev.filter((t) => !gone.has(t.id)));
      apply(new Set(), null);
      onTokenMoved?.();
    }
    if (gone.size < picked.length) setNotice('Could not delete all the tokens.');
  };

  const actions = useRef({ undo, copy, paste, remove });
  // data-no-pan: without it the map captures the pointer and the click never reaches the buttons.
  const confirmUi = confirmDelete ? (
    <div data-no-pan className="absolute bottom-3 left-3 z-30 max-w-sm" data-testid="delete-confirm">
      <ConfirmInline message={confirmDelete} confirmLabel="Delete" onConfirm={() => void doRemove()} onCancel={() => setConfirmDelete(null)} />
    </div>
  ) : null;
  actions.current = { undo, copy, paste, remove };
  const busyRef = useRef(busy);
  busyRef.current = busy;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || busyRef.current) return;
      const key = boardShortcut({ key: e.key, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, target: e.target as HTMLElement | null });
      if (!key) return;
      if (key === 'copy' && window.getSelection()?.toString()) return; // the person is copying text
      if (key === 'undo' && !undoRef.current) return; // let the browser have it
      if (key === 'copy' && !latest.current.isDm) return;
      if (key === 'paste' && !latest.current.isDm) return;
      e.preventDefault();
      if (key === 'undo') void actions.current.undo();
      else if (key === 'copy') actions.current.copy();
      else if (key === 'paste') void actions.current.paste();
      else void actions.current.remove();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const box: SelectionBox | null = marquee ? normalizeBox(marquee.start, marquee.current) : null;
  const overlay = box ? (
    <div
      className="pointer-events-none absolute border border-teal bg-teal/15"
      style={{ left: box.x0, top: box.y0, width: box.x1 - box.x0, height: box.y1 - box.y0, zIndex: 25 }}
      data-testid="selection-rect"
    />
  ) : null;

  const status =
    info || (isDm && ids.size > 1) ? (
      <div
        className="pointer-events-none absolute bottom-3 left-3 z-20 rounded-md border border-line bg-ink/90 px-3 py-1.5 text-aux text-bone"
        role="status"
        data-testid="selection-status"
      >
        {info ?? `${ids.size} selected. Drag to move, Ctrl+C copy, Delete remove.`}
      </div>
    ) : null;

  return {
    isSelected: (id) => ids.has(id),
    onTokenClick,
    beginMarquee,
    beginGroup,
    moveGroup,
    dropGroup,
    cancelGroup,
    recordMove: record,
    overlay,
    status: confirmUi ?? status,
  };
}
