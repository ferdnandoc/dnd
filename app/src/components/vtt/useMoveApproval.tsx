'use client';

import { useCallback, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { MapRow, TokenRow } from '@/lib/types';
import type { VisionPaint } from '@/lib/visionPaint';
import { setMapMoveApproval } from '@/lib/moveRequestActions';
import { wallMoveProblem } from '@/lib/moveWalls';
import type { WallSegment } from '@/lib/walls';
import { actionableRequests, currentRequest, destinationProblem, needsApproval } from '@/lib/moveRequests';
import { useMoveRequests } from '@/lib/useMoveRequests';
import { Button } from '@/components/ui/Button';
import { MoveApprovalBar } from './MoveApprovalBar';
import { MoveGhosts } from './MoveGhosts';

/** What the Board needs to turn a drag into a request (kept small so the Board change stays small). */
export type BoardMoveApproval = {
  needsApproval: (token: TokenRow) => boolean;
  /** Null when the walls let the token go there, otherwise a short message. Applies to direct moves and to requests. */
  wallProblem: (token: TokenRow, col: number, row: number) => string | null;
  /** Called on drop. Returns a short message when the destination is refused, otherwise sends the request. */
  onDrop: (token: TokenRow, col: number, row: number) => string | null;
  /** Ghosts, drawn inside the board layer. */
  overlay: ReactNode;
};

/**
 * Movement with game master approval, as one piece for MapTable: the Board prop, the game master's bar and
 * the status line over the map. Rules are in lib/moveRequests.ts; the database enforces who may do what.
 */
export function useMoveApproval({
  supabase,
  map,
  setMap,
  tokens,
  setTokens,
  isDm,
  userId,
  gridDims,
  walls,
  playerPaint,
  draggingIdRef,
  notifyTokensChanged,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>;
  map: MapRow;
  setMap: Dispatch<SetStateAction<MapRow>>;
  tokens: TokenRow[];
  setTokens: Dispatch<SetStateAction<TokenRow[]>>;
  isDm: boolean;
  userId: string;
  gridDims: { cols: number; rows: number };
  /** The walls of the map: a player's token cannot cross a wall, a closed door or a window. */
  walls: ReadonlyArray<WallSegment>;
  /** The mask the player's board draws in dynamic vision, or null in manual mode. */
  playerPaint: Pick<VisionPaint, 'black' | 'memory'> | null;
  /** Id of the token being dragged on the board, if any. */
  draggingIdRef: { current: string | null };
  notifyTokensChanged: () => void;
}): { board: BoardMoveApproval; bar: ReactNode; status: ReactNode } {
  // While a token is being dragged the board recomputes the player's vision around the dragged position.
  // The destination must be judged from where the token stood, so keep the last mask from before the drag.
  const stablePaint = useRef(playerPaint);
  if (!draggingIdRef.current) stablePaint.current = playerPaint;
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [settingError, setSettingError] = useState<string | null>(null);

  const moves = useMoveRequests({
    supabase,
    mapId: map.id,
    userId,
    isDm,
    required: map.require_move_approval,
    onMoved: (tokenId, col, row) =>
      setTokens((prev) => prev.map((t) => (t.id === tokenId ? { ...t, grid_col: col, grid_row: row } : t))),
    onTokensChanged: notifyTokensChanged,
  });

  const actionable = useMemo(() => actionableRequests(moves.live, tokens, moves.now), [moves.live, tokens, moves.now]);
  const current = currentRequest(actionable, chosenId);

  const board: BoardMoveApproval = {
    needsApproval: (token) => needsApproval({ isDm, map, token, userId }),
    wallProblem: (token, col, row) => wallMoveProblem({ isDm, token, col, row, walls }),
    onDrop: (token, col, row) => {
      const problem = destinationProblem({
        col,
        row,
        cols: gridDims.cols,
        rows: gridDims.rows,
        fogEnabled: map.fog_enabled,
        revealed: map.fog_revealed_cells,
        paint: stablePaint.current,
      });
      if (problem) return problem;
      void moves.request(token.id, col, row);
      return null;
    },
    overlay: (
      <MoveGhosts
        requests={isDm ? actionable : moves.live}
        tokens={tokens}
        cell={{ size: map.grid_cell_size_px, offsetX: map.grid_offset_x_px, offsetY: map.grid_offset_y_px }}
        width={gridDims.cols * map.grid_cell_size_px + map.grid_offset_x_px}
        height={gridDims.rows * map.grid_cell_size_px + map.grid_offset_y_px}
        currentId={current?.id ?? null}
        numbered={isDm}
      />
    ),
  };

  const setRequired = useCallback(
    async (next: boolean) => {
      setSaving(true);
      setSettingError(null);
      setMap((m) => ({ ...m, require_move_approval: next }));
      const res = await setMapMoveApproval(supabase as never, map.id, next);
      setSaving(false);
      if (res.error) {
        setMap((m) => ({ ...m, require_move_approval: !next }));
        setSettingError(res.error);
      }
    },
    [supabase, map.id, setMap],
  );

  const bar = isDm ? (
    <MoveApprovalBar
      required={map.require_move_approval}
      saving={saving}
      onSetRequired={(n) => void setRequired(n)}
      requests={actionable}
      tokens={tokens}
      busy={moves.busy}
      chosenId={chosenId}
      onChoose={setChosenId}
      onApprove={(id) => void moves.approve(id)}
      onDecline={(id) => void moves.decline(id)}
      onApproveAll={(ids) => void moves.approveAll(ids)}
      error={settingError ?? (moves.notice?.tone === 'error' ? moves.notice.text : null)}
    />
  ) : null;

  // Over the map (not in the layout): a line that appears and goes never moves the board.
  const mine = moves.live.filter((r) => r.requested_by === userId);
  const status =
    moves.notice || (!isDm && mine.length > 0) ? (
      <div
        className="pointer-events-none absolute bottom-3 right-3 z-20 items-end flex max-w-[min(24rem,90%)] flex-col gap-1"
        data-testid="move-status"
      >
        {!isDm &&
          mine.map((r) => (
            <div key={r.id} className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-md border border-teal/40 bg-ink/90 px-3 py-1.5" role="status">
              <span className="text-aux text-bone">Move requested. Waiting for the game master.</span>
              <Button size="sm" variant="secondary" onClick={() => void moves.cancel(r.id)}>
                Cancel request
              </Button>
            </div>
          ))}
        {moves.notice && !(isDm && moves.notice.tone === 'error') && (
          <p
            className={`pointer-events-auto rounded-md border bg-ink/90 px-3 py-1.5 text-aux ${moves.notice.tone === 'error' ? 'border-danger text-danger-soft' : 'border-line text-bone'}`}
            role={moves.notice.tone === 'error' ? 'alert' : 'status'}
            data-testid="move-notice"
          >
            {moves.notice.text}
          </p>
        )}
      </div>
    ) : null;

  return { board, bar, status };
}
