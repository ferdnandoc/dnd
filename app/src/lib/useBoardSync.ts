'use client';

import { useEffect, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { MapRow, TokenRow } from '@/lib/types';

/**
 * Live sync for a board: token inserts/moves/locks/deletes and map (fog/grid)
 * changes made by the DM or other players arrive without a reload.
 * Returns whether the realtime channel is subscribed.
 */
export function useBoardSync({
  supabase,
  mapId,
  draggingIdRef,
  setTokens,
  setMap,
}: {
  // Loosely typed: the app's browser client is a SupabaseClient<Database>.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>;
  mapId: string;
  draggingIdRef: MutableRefObject<string | null>;
  setTokens: Dispatch<SetStateAction<TokenRow[]>>;
  setMap: Dispatch<SetStateAction<MapRow>>;
}): boolean {
  const [isLive, setIsLive] = useState(false);

  useEffect(() => {
    const removeToken = (removedId: string) => setTokens((prev) => prev.filter((t) => t.id !== removedId));

    const channel = supabase
      .channel(`board:${mapId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tokens', filter: `map_id=eq.${mapId}` },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const inserted = payload.new as unknown as TokenRow;
            setTokens((prev) => (prev.some((t) => t.id === inserted.id) ? prev : [...prev, inserted]));
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as unknown as TokenRow;
            if (updated.id === draggingIdRef.current) return; // don't fight an in-progress local drag
            setTokens((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          } else if (payload.eventType === 'DELETE') {
            removeToken((payload.old as { id: string }).id);
          }
        },
      )
      // Realtime does not apply column filters to DELETE events (the old row
      // only carries the primary key), so listen unfiltered. Removing an id
      // that is not on this board is a no-op.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'tokens' }, (payload) => {
        const removedId = (payload.old as { id?: string }).id;
        if (removedId) removeToken(removedId);
      })
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'maps', filter: `id=eq.${mapId}` },
        (payload) => {
          const updated = payload.new as unknown as MapRow;
          setMap((prev) => ({ ...prev, ...updated }));
        },
      )
      .subscribe((status) => setIsLive(status === 'SUBSCRIBED'));

    return () => {
      setIsLive(false);
      void supabase.removeChannel(channel);
    };
  }, [mapId, supabase, draggingIdRef, setTokens, setMap]);

  return isLive;
}
