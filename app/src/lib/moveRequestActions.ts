import type { createClient } from '@/lib/supabase/client';
import { MOVE_MESSAGES, describeMoveFailure, type MoveRequestRow } from '@/lib/moveRequests';

type Supabase = ReturnType<typeof createClient>;
export type MoveResult = { error: string | null; request: MoveRequestRow | null };

const asRow = (data: unknown): MoveRequestRow | null =>
  data && typeof data === 'object' && !Array.isArray(data) ? (data as MoveRequestRow) : null;

/** The player's path: ask for a move. The database re-checks owner, lock, origin, fog and the map setting. */
export async function requestTokenMove(supabase: Supabase, tokenId: string, col: number, row: number): Promise<MoveResult> {
  const { data, error } = await supabase.rpc('request_token_move', { p_token_id: tokenId, p_col: col, p_row: row });
  const request = asRow(data);
  if (error || !request) return { error: describeMoveFailure(error, MOVE_MESSAGES.requestFailed), request: null };
  return { error: null, request };
}

/** The game master's path: move the token and mark the request, in one transaction. */
export async function approveTokenMove(supabase: Supabase, requestId: string): Promise<MoveResult> {
  const { data, error } = await supabase.rpc('approve_token_move', { p_request_id: requestId });
  const request = asRow(data);
  if (error || !request) return { error: describeMoveFailure(error, MOVE_MESSAGES.decideFailed), request: null };
  // The database marks a request stale when the token is not on its origin cell any more.
  if (request.status === 'stale') return { error: MOVE_MESSAGES.outOfDate, request };
  return { error: null, request };
}

export async function declineTokenMove(supabase: Supabase, requestId: string): Promise<MoveResult> {
  const { data, error } = await supabase.rpc('decline_token_move', { p_request_id: requestId });
  const request = asRow(data);
  if (error || !request) return { error: describeMoveFailure(error, MOVE_MESSAGES.decideFailed), request: null };
  return { error: null, request };
}

/** The player takes back their own request. select() so a delete ignored by RLS is noticed. */
export async function cancelTokenMove(supabase: Supabase, requestId: string): Promise<{ error: string | null }> {
  const { data, error } = await supabase.from('token_move_requests').delete().eq('id', requestId).select('id');
  return { error: error || !data || data.length === 0 ? MOVE_MESSAGES.decideFailed : null };
}

/** The game master turns approval on or off for one map. select() detects a write RLS ignored. */
export async function setMapMoveApproval(supabase: Supabase, mapId: string, required: boolean): Promise<{ error: string | null }> {
  const { data, error } = await supabase.from('maps').update({ require_move_approval: required }).eq('id', mapId).select('id');
  return { error: error || !data || data.length === 0 ? 'Could not change the setting. Try again.' : null };
}
