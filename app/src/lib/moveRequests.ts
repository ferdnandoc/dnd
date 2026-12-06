// Pure rules for movement with game master approval. No React, no Supabase.
// What the database guarantees and what is only the client is in
// docs/superpowers/specs/2026-12-03-movimento-aprovado-design.md (section 6.2).

import type { Database } from '@/lib/database.types';
import type { MapRow, TokenRow } from '@/lib/types';
import type { VisionPaint } from '@/lib/visionPaint';
import { WALL_MOVE_MESSAGE } from '@/lib/moveWalls';

export type MoveRequestStatus = 'pending' | 'approved' | 'declined' | 'stale';
export type MoveRequestRow = Omit<Database['public']['Tables']['token_move_requests']['Row'], 'status'> & {
  status: MoveRequestStatus;
};

export const MOVE_MESSAGES = {
  notVisible: 'You can only move to cells you can see.',
  outside: 'That cell is outside the map.',
  declined: 'Move declined',
  approved: 'Move approved',
  stale: 'Move request is out of date. Drag the token again.',
  requestFailed: 'Could not send the move request. Try again.',
  decideFailed: 'Could not update the request. Try again.',
  outOfDate: 'That request is out of date. The token is already somewhere else.',
  expired: 'That request expired. Ask the player to move again.',
  alreadyDone: 'That request was already handled.',
  approvalOff: 'Moves no longer need approval on this map. Drag the token again.',
  tryAgain: 'Could not move the token. Try again.',
} as const;

/** True when a drag by this person must become a request instead of a move. The GM always moves directly. */
export function needsApproval(a: {
  isDm: boolean;
  map: Pick<MapRow, 'require_move_approval'>;
  token: Pick<TokenRow, 'owner_user_id'>;
  userId: string;
}): boolean {
  return !a.isDm && a.map.require_move_approval && a.token.owner_user_id === a.userId;
}

/** Pending requests that have not expired, oldest first. */
export function liveRequests(rows: readonly MoveRequestRow[], nowMs: number): MoveRequestRow[] {
  return rows
    .filter((r) => r.status === 'pending' && Date.parse(r.expires_at) > nowMs)
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id));
}

/** Live requests whose token still stands on the origin cell (otherwise the database would call them stale). */
export function actionableRequests(
  rows: readonly MoveRequestRow[],
  tokens: readonly Pick<TokenRow, 'id' | 'grid_col' | 'grid_row'>[],
  nowMs: number,
): MoveRequestRow[] {
  const byId = new Map(tokens.map((t) => [t.id, t]));
  return liveRequests(rows, nowMs).filter((r) => {
    const t = byId.get(r.token_id);
    return !!t && t.grid_col === r.from_col && t.grid_row === r.from_row;
  });
}

export function upsertRequest(prev: readonly MoveRequestRow[], next: MoveRequestRow): MoveRequestRow[] {
  const rest = prev.filter((r) => r.id !== next.id);
  // A new pending request replaces any older row of the same token (the database does the same).
  const cleaned = rest.filter((r) => r.token_id !== next.token_id || r.created_at > next.created_at);
  return [...cleaned, next];
}

export function removeRequest(prev: readonly MoveRequestRow[], id: string): MoveRequestRow[] {
  return prev.filter((r) => r.id !== id);
}

/** The text a player sees when their request is resolved; null when nothing needs saying. */
export function outcomeNotice(prev: MoveRequestRow | undefined, next: MoveRequestRow, userId: string): string | null {
  if (next.requested_by !== userId) return null;
  if (prev && prev.status !== 'pending') return null;
  if (next.status === 'declined') return MOVE_MESSAGES.declined;
  if (next.status === 'approved') return MOVE_MESSAGES.approved;
  if (next.status === 'stale') return MOVE_MESSAGES.stale;
  return null;
}

/**
 * Can this player see the cell? Dynamic vision hands over the mask the board already draws for them
 * (black: unrevealed fog or no sight at all, memory: explored but not seen now); manual mode uses the
 * revealed cells. This is the CLIENT rule: the database only checks the manual fog.
 */
export function cellVisibleToPlayer(a: {
  col: number;
  row: number;
  cols: number;
  rows: number;
  fogEnabled: boolean;
  revealed: ReadonlyArray<readonly number[]>;
  paint: (Pick<VisionPaint, 'black' | 'memory'> & Partial<Pick<VisionPaint, 'sub' | 'unseen'>>) | null;
}): boolean {
  if (a.col < 0 || a.row < 0 || a.col >= a.cols || a.row >= a.rows) return false;
  if (a.paint) {
    // The masks are sampled `sub` times per square on each axis: read the sample at the centre of the cell.
    const sub = a.paint.sub ?? 1;
    const mid = Math.floor(sub / 2);
    const i = (a.row * sub + mid) * (a.cols * sub) + a.col * sub + mid;
    return a.paint.black?.[i] !== 1 && a.paint.memory?.[i] !== 1 && a.paint.unseen?.[i] !== 1;
  }
  if (!a.fogEnabled) return true;
  return a.revealed.some((c) => c.length === 2 && c[0] === a.col && c[1] === a.row);
}

/** Null when the destination may be requested, otherwise the short message for the player. */
export function destinationProblem(a: Parameters<typeof cellVisibleToPlayer>[0]): string | null {
  if (a.col < 0 || a.row < 0 || a.col >= a.cols || a.row >= a.rows) return MOVE_MESSAGES.outside;
  return cellVisibleToPlayer(a) ? null : MOVE_MESSAGES.notVisible;
}

type Failure = { message?: string | null; code?: string | null } | null | undefined;

/** Short text for an error of request_token_move, approve_token_move or decline_token_move. */
export function describeMoveFailure(error: Failure, fallback: string): string {
  const m = error?.message ?? '';
  if (m.includes('move_destination_hidden')) return MOVE_MESSAGES.notVisible;
  if (m.includes('move_wall_blocked')) return WALL_MOVE_MESSAGE;
  if (m.includes('move_out_of_range')) return MOVE_MESSAGES.outside;
  if (m.includes('move_approval_not_required')) return MOVE_MESSAGES.approvalOff;
  if (m.includes('move_request_expired')) return MOVE_MESSAGES.expired;
  if (m.includes('move_request_not_pending') || m.includes('move_request_not_found')) return MOVE_MESSAGES.alreadyDone;
  if (m.includes('move_map_unavailable')) return 'This map is not available right now.';
  if (m.includes('move_request_not_applied')) return MOVE_MESSAGES.tryAgain;
  if (m.includes('move_token_locked')) return 'The game master locked this token.';
  return fallback;
}

export type MoveShortcut = 'approve' | 'decline' | 'approveAll';

/** Keyboard shortcuts of the GM bar: A approves, D declines, Shift+A approves all. Typing in a field never triggers them. */
export function moveShortcut(e: {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  target: { tagName?: string; isContentEditable?: boolean; closest?: (s: string) => unknown } | null;
}): MoveShortcut | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const tag = e.target?.tagName?.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return null;
  const k = e.key.toLowerCase();
  if (k === 'a') return e.shiftKey ? 'approveAll' : 'approve';
  if (k === 'd' && !e.shiftKey) return 'decline';
  return null;
}

/** "(3, 4) to (5, 6)", cells counted from 1 like the player sees them. */
export function describeMove(r: Pick<MoveRequestRow, 'from_col' | 'from_row' | 'to_col' | 'to_row'>): string {
  return `(${r.from_col + 1}, ${r.from_row + 1}) to (${r.to_col + 1}, ${r.to_row + 1})`;
}

/** The request the shortcuts act on: the chosen one if it is still actionable, else the oldest. */
export function currentRequest(actionable: readonly MoveRequestRow[], chosenId: string | null): MoveRequestRow | null {
  return actionable.find((r) => r.id === chosenId) ?? actionable[0] ?? null;
}
