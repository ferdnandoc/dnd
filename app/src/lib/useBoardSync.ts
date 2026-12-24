'use client';

import { useCallback, useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { MapRow, TokenRow } from '@/lib/types';
import { createCoalescer } from '@/lib/coalesce';
import { boardEventsTopic, channelHasName, upsertToken } from '@/lib/tokenSync';

const RELOAD_WAIT_MS = 300;

export type EncounterTable = 'encounters' | 'encounter_combatants' | 'encounter_combatant_stats';
export type EncounterRealtimeEvent = {
  table: EncounterTable;
  eventType: 'INSERT' | 'UPDATE' | 'DELETE';
  new: Record<string, unknown>;
  old: Record<string, unknown>;
};

export type LightRealtimeEvent = {
  eventType: 'INSERT' | 'UPDATE' | 'DELETE';
  new: Record<string, unknown>;
  old: Record<string, unknown>;
};

const ENCOUNTER_TABLES: EncounterTable[] = ['encounters', 'encounter_combatants', 'encounter_combatant_stats'];

/**
 * Live sync for a board: token inserts/moves/locks/deletes and map (fog/grid)
 * changes made by the DM or other players arrive without a reload.
 * Encounter table events are handed to onEncounterEvent as they arrive (the
 * database already filters them by RLS); onReconnect fires on every
 * SUBSCRIBED after the first.
 *
 * Players cannot read tokens under fog (RLS), so for them a map UPDATE (fog
 * revealed) or a 'tokens-changed' broadcast (a token moved, possibly into the
 * fog, where no UPDATE reaches them) schedules reloadTokens, debounced by
 * 300 ms (one reload per burst). notifyTokensChanged() sends that broadcast.
 */
export function useBoardSync({
  supabase,
  mapId,
  draggingIdRef,
  setTokens,
  setMap,
  isDm,
  reloadTokens,
  onEncounterEvent,
  onLightEvent,
  onReconnect,
}: {
  // Loosely typed: the app's browser client is a SupabaseClient<Database>.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>;
  mapId: string;
  draggingIdRef: MutableRefObject<string | null>;
  setTokens: Dispatch<SetStateAction<TokenRow[]>>;
  setMap: Dispatch<SetStateAction<MapRow>>;
  isDm: boolean;
  reloadTokens: () => void;
  onEncounterEvent?: (e: EncounterRealtimeEvent) => void;
  onLightEvent?: (e: LightRealtimeEvent) => void;
  onReconnect?: () => void;
}): { isLive: boolean; notifyTokensChanged: () => void } {
  const [isLive, setIsLive] = useState(false);
  // Latest callbacks, so a new function identity does not resubscribe the channel.
  const onEncounterEventRef = useRef(onEncounterEvent);
  const onLightEventRef = useRef(onLightEvent);
  const onReconnectRef = useRef(onReconnect);
  const reloadTokensRef = useRef(reloadTokens);
  const eventsChannelRef = useRef<ReturnType<SupabaseClient['channel']> | null>(null);
  const eventsSubscribedRef = useRef(false);
  useEffect(() => {
    reloadTokensRef.current = reloadTokens;
    onEncounterEventRef.current = onEncounterEvent;
    onLightEventRef.current = onLightEvent;
    onReconnectRef.current = onReconnect;
  });

  useEffect(() => {
    const removeToken = (removedId: string) => setTokens((prev) => prev.filter((t) => t.id !== removedId));

    const reload = createCoalescer(() => reloadTokensRef.current(), RELOAD_WAIT_MS);
    const scheduleReload = () => {
      if (!isDm) reload.schedule();
    };

    let subscribedCount = 0;
    let channel = supabase
      // Unique topic per effect run: the browser client is a singleton and a
      // channel with the same topic may still be 'leaving' (see useCampaignChat).
      .channel(`board:${mapId}:${crypto.randomUUID()}`)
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
            setTokens((prev) => upsertToken(prev, updated));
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
          scheduleReload();
        },
      )

    const forward = (table: EncounterTable) => (payload: Record<string, unknown>) => {
      onEncounterEventRef.current?.({
        table,
        eventType: payload.eventType as EncounterRealtimeEvent['eventType'],
        new: (payload.new as Record<string, unknown>) ?? {},
        old: (payload.old as Record<string, unknown>) ?? {},
      });
    };
    for (const table of ENCOUNTER_TABLES) {
      channel = channel
        .on('postgres_changes', { event: '*', schema: 'public', table, filter: `map_id=eq.${mapId}` }, forward(table))
        // DELETE events carry only the primary key, so they cannot be filtered by map.
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table }, forward(table));
    }

    const forwardLight = (payload: Record<string, unknown>) => {
      onLightEventRef.current?.({
        eventType: payload.eventType as LightRealtimeEvent['eventType'],
        new: (payload.new as Record<string, unknown>) ?? {},
        old: (payload.old as Record<string, unknown>) ?? {},
      });
    };
    channel = channel
      .on('postgres_changes', { event: '*', schema: 'public', table: 'map_lights', filter: `map_id=eq.${mapId}` }, forwardLight)
      // DELETE events carry only the primary key, so they cannot be filtered by map.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'map_lights' }, forwardLight);

    channel.subscribe((status) => {
      setIsLive(status === 'SUBSCRIBED');
      if (status === 'SUBSCRIBED') {
        subscribedCount += 1;
        if (subscribedCount > 1) onReconnectRef.current?.();
      }
    });

    return () => {
      reload.cancel();
      setIsLive(false);
      void supabase.removeChannel(channel);
    };
  }, [mapId, supabase, draggingIdRef, setTokens, setMap, isDm]);

  // Broadcast channel with a FIXED topic shared by the DM and every player of
  // this map (the postgres_changes channel above has a per-client topic, so a
  // broadcast sent there would never reach anyone else).
  useEffect(() => {
    const name = boardEventsTopic(mapId);
    // A previous channel with this topic may still be 'leaving' (singleton
    // client); drop it before creating ours.
    for (const existing of supabase.getChannels()) {
      if (channelHasName(existing.topic, name)) void supabase.removeChannel(existing);
    }
    const reload = createCoalescer(() => reloadTokensRef.current(), RELOAD_WAIT_MS);
    const channel = supabase
      .channel(name, { config: { private: true } })
      .on('broadcast', { event: 'tokens-changed' }, () => {
        if (!isDm) reload.schedule();
      });
    eventsChannelRef.current = channel;
    eventsSubscribedRef.current = false;
    channel.subscribe((status) => {
      if (eventsChannelRef.current !== channel) return;
      eventsSubscribedRef.current = status === 'SUBSCRIBED';
    });
    return () => {
      reload.cancel();
      if (eventsChannelRef.current === channel) {
        eventsChannelRef.current = null;
        eventsSubscribedRef.current = false;
      }
      void supabase.removeChannel(channel);
    };
  }, [mapId, supabase, isDm]);

  const notifyTokensChanged = useCallback(() => {
    // Before SUBSCRIBED a send would fall back to HTTP; just skip: the next
    // move notifies again and players resync on reconnect anyway.
    if (!eventsSubscribedRef.current) return;
    void eventsChannelRef.current?.send({ type: 'broadcast', event: 'tokens-changed', payload: {} });
  }, []);

  return { isLive, notifyTokensChanged };
}
