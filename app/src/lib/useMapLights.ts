'use client';

import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { MapLightRow } from '@/lib/types';
import type { LightRealtimeEvent } from '@/lib/useBoardSync';

export const LIGHT_SAVE_ERROR = 'Could not save. Try again.';

export type NewLight = {
  col: number;
  row: number;
  kind: 'light' | 'darkness';
  bright_ft: number;
  dim_ft: number;
  label: string;
};

/** Merges one realtime event into the list (by id). Pure, so it can be tested. */
export function applyLightEvent(prev: MapLightRow[], e: LightRealtimeEvent): MapLightRow[] {
  if (e.eventType === 'DELETE') {
    const id = (e.old as { id?: string }).id;
    return id ? prev.filter((l) => l.id !== id) : prev;
  }
  const row = e.new as unknown as MapLightRow;
  if (!row?.id) return prev;
  return prev.some((l) => l.id === row.id) ? prev.map((l) => (l.id === row.id ? row : l)) : [...prev, row];
}

/**
 * The lights of one map. The game master reads them all; a player reads only those the database
 * lets through (see the vision_lights migration), so the player reloads when the fog changes.
 */
export function useMapLights({
  supabase,
  mapId,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>;
  mapId: string;
}) {
  const [lights, setLights] = useState<MapLightRow[]>([]);

  const reload = useCallback(() => {
    void supabase
      .from('map_lights')
      .select('*')
      .eq('map_id', mapId)
      .order('created_at')
      .then(({ data, error }: { data: unknown[] | null; error: unknown }) => {
        if (!error && data) setLights(data as unknown as MapLightRow[]);
      });
  }, [supabase, mapId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const handleRealtime = useCallback((e: LightRealtimeEvent) => setLights((prev) => applyLightEvent(prev, e)), []);

  const add = useCallback(
    async (l: NewLight): Promise<{ error: string | null }> => {
      const { data, error } = await supabase
        .from('map_lights')
        .insert({ ...l, map_id: mapId })
        .select('*')
        .single();
      if (error || !data) return { error: LIGHT_SAVE_ERROR };
      const row = data as unknown as MapLightRow;
      setLights((prev) => (prev.some((x) => x.id === row.id) ? prev : [...prev, row]));
      return { error: null };
    },
    [supabase, mapId],
  );

  const move = useCallback(
    async (id: string, col: number, row: number): Promise<{ error: string | null }> => {
      const { data, error } = await supabase.from('map_lights').update({ col, row }).eq('id', id).select('*').single();
      if (error || !data) return { error: LIGHT_SAVE_ERROR };
      const next = data as unknown as MapLightRow;
      setLights((prev) => prev.map((l) => (l.id === id ? next : l)));
      return { error: null };
    },
    [supabase],
  );

  const remove = useCallback(
    async (id: string): Promise<{ error: string | null }> => {
      const { error } = await supabase.from('map_lights').delete().eq('id', id);
      if (error) return { error: LIGHT_SAVE_ERROR };
      setLights((prev) => prev.filter((l) => l.id !== id));
      return { error: null };
    },
    [supabase],
  );

  return { lights, handleRealtime, reload, add, move, remove };
}
