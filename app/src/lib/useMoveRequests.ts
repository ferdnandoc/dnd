'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  approveTokenMove,
  cancelTokenMove,
  declineTokenMove,
  requestTokenMove,
} from '@/lib/moveRequestActions';
import {
  MOVE_MESSAGES,
  liveRequests,
  outcomeNotice,
  removeRequest,
  upsertRequest,
  type MoveRequestRow,
} from '@/lib/moveRequests';

export type MoveNotice = { tone: 'info' | 'error'; text: string };

const TICK_MS = 15_000;
const NOTICE_MS = 5_000;

/**
 * Move requests of one map. The database already decides who may read them (the game master reads all,
 * a player only their own), so this hook never filters by person: it loads what RLS returns, applies
 * Realtime changes and hides expired requests.
 */
export function useMoveRequests({
  supabase,
  mapId,
  userId,
  isDm,
  required,
  onMoved,
  onTokensChanged,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>;
  mapId: string;
  userId: string;
  isDm: boolean;
  /** maps.require_move_approval. When it turns off the database drops the pending requests. */
  required: boolean;
  /** The token really moved (an approval): update the local token list. */
  onMoved?: (tokenId: string, col: number, row: number) => void;
  /** Tell the other clients to reload what they can see. */
  onTokensChanged?: () => void;
}) {
  const [rows, setRows] = useState<MoveRequestRow[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [notice, setNotice] = useState<MoveNotice | null>(null);
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbacks = useRef({ onMoved, onTokensChanged });
  callbacks.current = { onMoved, onTokensChanged };

  const say = useCallback((n: MoveNotice | null) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice(n);
    if (n) noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS);
  }, []);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('token_move_requests').select('*').eq('map_id', mapId);
    if (!error && data) setRows(data as unknown as MoveRequestRow[]);
  }, [supabase, mapId]);

  // Initial load and Realtime. The topic is unique per run (the browser client is a singleton).
  useEffect(() => {
    void load();
    let subscribed = 0;
    const channel = supabase
      .channel(`moves:${mapId}:${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'token_move_requests', filter: `map_id=eq.${mapId}` },
        (payload: { eventType: string; new: unknown; old: unknown }) => {
          if (payload.eventType === 'DELETE') {
            const id = (payload.old as { id?: string }).id;
            if (id) setRows((prev) => removeRequest(prev, id));
            return;
          }
          const next = payload.new as MoveRequestRow;
          const before = rowsRef.current.find((r) => r.id === next.id);
          const text = outcomeNotice(before, next, userId);
          if (text) say({ tone: 'info', text });
          setRows((prev) => upsertRequest(prev, next));
        },
      )
      // DELETE events carry only the primary key and cannot be filtered by map; removing an unknown id is a no-op.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'token_move_requests' }, (payload: { old: unknown }) => {
        const id = (payload.old as { id?: string }).id;
        if (id) setRows((prev) => removeRequest(prev, id));
      })
      .subscribe((status: string) => {
        if (status === 'SUBSCRIBED') {
          subscribed += 1;
          if (subscribed > 1) void load();
        }
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, mapId, userId, load, say]);

  // Expired requests disappear without a reload.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, []);

  // Approval switched off: nothing is waiting any more.
  useEffect(() => {
    if (!required) setRows([]);
  }, [required]);

  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    [],
  );

  const mark = (id: string, on: boolean) =>
    setBusy((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  /** Player: ask to move a token. Returns the error text, or null. */
  const request = useCallback(
    async (tokenId: string, col: number, row: number): Promise<string | null> => {
      const res = await requestTokenMove(supabase as never, tokenId, col, row);
      if (res.error || !res.request) {
        say({ tone: 'error', text: res.error ?? MOVE_MESSAGES.requestFailed });
        return res.error ?? MOVE_MESSAGES.requestFailed;
      }
      setRows((prev) => upsertRequest(prev, res.request!));
      return null;
    },
    [supabase, say],
  );

  const cancel = useCallback(
    async (id: string) => {
      const res = await cancelTokenMove(supabase as never, id);
      if (res.error) say({ tone: 'error', text: res.error });
      else setRows((prev) => removeRequest(prev, id));
    },
    [supabase, say],
  );

  /** GM: approve one request. True when the token moved. */
  const approve = useCallback(
    async (id: string): Promise<boolean> => {
      mark(id, true);
      const res = await approveTokenMove(supabase as never, id);
      mark(id, false);
      if (res.request) setRows((prev) => upsertRequest(prev, res.request!));
      if (res.error) {
        say({ tone: 'error', text: res.error });
        return false;
      }
      const r = res.request!;
      callbacks.current.onMoved?.(r.token_id, r.to_col, r.to_row);
      callbacks.current.onTokensChanged?.();
      return true;
    },
    [supabase, say],
  );

  const decline = useCallback(
    async (id: string): Promise<boolean> => {
      mark(id, true);
      const res = await declineTokenMove(supabase as never, id);
      mark(id, false);
      if (res.request) setRows((prev) => upsertRequest(prev, res.request!));
      if (res.error) {
        say({ tone: 'error', text: res.error });
        return false;
      }
      return true;
    },
    [supabase, say],
  );

  /** GM: approve many, one after the other (each approval is its own atomic call). */
  const approveAll = useCallback(
    async (ids: readonly string[]) => {
      let ok = 0;
      for (const id of ids) {
        if (await approve(id)) ok += 1;
      }
      if (ok === ids.length) say({ tone: 'info', text: ok === 1 ? 'Move approved' : `${ok} moves approved` });
    },
    [approve, say],
  );

  return {
    rows,
    live: liveRequests(rows, now),
    now,
    notice,
    busy,
    isDm,
    request,
    cancel,
    approve,
    decline,
    approveAll,
    dismissNotice: () => say(null),
  };
}
