'use client';

import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { MapWallRow } from '@/lib/types';
import type { WallKind } from '@/lib/walls';

export const WALL_SAVE_ERROR = 'Could not save. Try again.';

export type WallRealtimeEvent = {
  eventType: 'INSERT' | 'UPDATE' | 'DELETE';
  new: Record<string, unknown>;
  old: Record<string, unknown>;
};

/** Merges one realtime event into the list (by id). Pure, so it can be tested. */
export function applyWallEvent(prev: MapWallRow[], e: WallRealtimeEvent): MapWallRow[] {
  if (e.eventType === 'DELETE') {
    const id = (e.old as { id?: string }).id;
    return id ? prev.filter((w) => w.id !== id) : prev;
  }
  const row = e.new as unknown as MapWallRow;
  if (!row?.id) return prev;
  return prev.some((w) => w.id === row.id) ? prev.map((w) => (w.id === row.id ? row : w)) : [...prev, row];
}

/**
 * The walls of one map, live: doors opened by the game master update on every screen. The game
 * master writes; everyone who can read the map reads (RLS), so there is nothing to filter here.
 */
export function useMapWalls({
  supabase,
  mapId,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>;
  mapId: string;
}) {
  const [walls, setWalls] = useState<MapWallRow[]>([]);
  // Walls that are secret doors. Only the game master reads this table; players get nothing.
  const [secretIds, setSecretIds] = useState<ReadonlySet<string>>(new Set());

  const reloadSecrets = useCallback(() => {
    void supabase
      .from('map_secret_doors')
      .select('wall_id, map_walls!inner(map_id)')
      .eq('map_walls.map_id', mapId)
      .then(({ data, error }: { data: unknown[] | null; error: unknown }) => {
        if (!error && data) setSecretIds(new Set((data as { wall_id: string }[]).map((d) => d.wall_id)));
      });
  }, [supabase, mapId]);

  const reload = useCallback(() => {
    void supabase
      .from('map_walls')
      .select('*')
      .eq('map_id', mapId)
      .order('created_at')
      .then(({ data, error }: { data: unknown[] | null; error: unknown }) => {
        if (!error && data) setWalls(data as unknown as MapWallRow[]);
      });
  }, [supabase, mapId]);

  useEffect(() => {
    reload();
    reloadSecrets();
    const handle = (payload: Record<string, unknown>) =>
      setWalls((prev) =>
        applyWallEvent(prev, {
          eventType: payload.eventType as WallRealtimeEvent['eventType'],
          new: (payload.new as Record<string, unknown>) ?? {},
          old: (payload.old as Record<string, unknown>) ?? {},
        }),
      );
    let subscribed = 0;
    const channel = supabase
      .channel(`map-walls-${mapId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'map_walls', filter: `map_id=eq.${mapId}` }, handle)
      // DELETE events carry only the primary key, so they cannot be filtered by map.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'map_walls' }, handle)
      .subscribe((status: string) => {
        if (status === 'SUBSCRIBED') {
          subscribed += 1;
          if (subscribed > 1) reload();
        }
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, mapId, reload, reloadSecrets]);

  const add = useCallback(
    async (seg: { x1: number; y1: number; x2: number; y2: number; kind: WallKind }): Promise<{ error: string | null }> => {
      const { data, error } = await supabase.from('map_walls').insert({ ...seg, map_id: mapId }).select('*').single();
      if (error || !data) return { error: WALL_SAVE_ERROR };
      const row = data as unknown as MapWallRow;
      setWalls((prev) => (prev.some((w) => w.id === row.id) ? prev : [...prev, row]));
      return { error: null };
    },
    [supabase, mapId],
  );

  const setDoorOpen = useCallback(
    async (id: string, open: boolean): Promise<{ error: string | null }> => {
      const { data, error } = await supabase.from('map_walls').update({ door_open: open }).eq('id', id).select('*').single();
      if (error || !data) return { error: WALL_SAVE_ERROR };
      const next = data as unknown as MapWallRow;
      setWalls((prev) => prev.map((w) => (w.id === id ? next : w)));
      return { error: null };
    },
    [supabase],
  );

  /** Hides a door behind a plain wall (players cannot tell), or reveals it again. */
  const setSecret = useCallback(
    async (id: string, secret: boolean): Promise<{ error: string | null }> => {
      const { data, error } = await supabase.rpc('map_wall_set_secret', { p_wall: id, p_secret: secret });
      if (error || !data) return { error: WALL_SAVE_ERROR };
      const next = data as unknown as MapWallRow;
      setWalls((prev) => prev.map((w) => (w.id === id ? next : w)));
      reloadSecrets();
      return { error: null };
    },
    [supabase, reloadSecrets],
  );

  const remove = useCallback(
    async (id: string): Promise<{ error: string | null }> => {
      const { error } = await supabase.from('map_walls').delete().eq('id', id);
      if (error) return { error: WALL_SAVE_ERROR };
      setWalls((prev) => prev.filter((w) => w.id !== id));
      return { error: null };
    },
    [supabase],
  );

  return { walls, secretIds, reload, add, setDoorOpen, setSecret, remove };
}
