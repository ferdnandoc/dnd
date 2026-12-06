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
  /** Cone (10 to 360), direction (0 to 359, 0 up) and edge sharpness (0 to 100); omitted means the column default. */
  light_angle?: number;
  light_rotation?: number;
  light_sharpness?: number;
  /** The game master's note, stored apart (map_light_notes) so a player never receives it. */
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
 * The lights of one map. The game master reads them all, with their notes (a separate table the
 * database never shows to players); a player reads only the lights the database lets through (see
 * the vision_lights migration), so the player reloads when the fog changes.
 */
export function useMapLights({
  supabase,
  mapId,
  isDm,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>;
  mapId: string;
  isDm: boolean;
}) {
  const [lights, setLights] = useState<MapLightRow[]>([]);
  const [labels, setLabels] = useState<Record<string, string>>({});

  const reload = useCallback(() => {
    void supabase
      .from('map_lights')
      .select('*')
      .eq('map_id', mapId)
      .order('created_at')
      .then(({ data, error }: { data: unknown[] | null; error: unknown }) => {
        if (!error && data) setLights(data as unknown as MapLightRow[]);
      });
    if (!isDm) return;
    void supabase
      .from('map_light_notes')
      .select('light_id,label')
      .then(({ data, error }: { data: { light_id: string; label: string }[] | null; error: unknown }) => {
        if (!error && data) setLabels(Object.fromEntries(data.map((n) => [n.light_id, n.label])));
      });
  }, [supabase, mapId, isDm]);

  useEffect(() => {
    reload();
  }, [reload]);

  const handleRealtime = useCallback((e: LightRealtimeEvent) => setLights((prev) => applyLightEvent(prev, e)), []);

  const add = useCallback(
    async (l: NewLight): Promise<{ error: string | null }> => {
      const { label, ...light } = l;
      const { data, error } = await supabase.from('map_lights').insert({ ...light, map_id: mapId }).select('*').single();
      if (error || !data) return { error: LIGHT_SAVE_ERROR };
      const row = data as unknown as MapLightRow;
      if (label) {
        const note = await supabase.from('map_light_notes').insert({ light_id: row.id, campaign_id: row.campaign_id, label });
        if (note.error) {
          await supabase.from('map_lights').delete().eq('id', row.id);
          return { error: LIGHT_SAVE_ERROR };
        }
        setLabels((prev) => ({ ...prev, [row.id]: label }));
      }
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

  /** Changes the cone, direction or sharpness of one light. The database checks the ranges. */
  const setOptions = useCallback(
    async (
      id: string,
      patch: Partial<Pick<MapLightRow, 'light_angle' | 'light_rotation' | 'light_sharpness'>>,
    ): Promise<{ error: string | null }> => {
      const { data, error } = await supabase.from('map_lights').update(patch).eq('id', id).select('*').single();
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
      setLabels((prev) => {
        const { [id]: _gone, ...rest } = prev;
        return rest;
      });
      return { error: null };
    },
    [supabase],
  );

  return { lights, labels, handleRealtime, reload, add, move, setOptions, remove };
}
