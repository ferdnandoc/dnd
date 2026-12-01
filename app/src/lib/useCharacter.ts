'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Database } from '@/lib/database.types';
import { createClient } from '@/lib/supabase/client';
import type { CharacterRow } from '@/lib/types';

export type CharacterPatch = Database['public']['Tables']['characters']['Update'];
export type SheetStatus = 'connecting' | 'live' | 'reconnecting';

const ERR_SAVE = 'Could not save the change. Check your connection and try again.';

export function useCharacter(initial: CharacterRow) {
  const supabase = useMemo(() => createClient(), []);
  const id = initial.id;
  const [state, setState] = useState<CharacterRow>(initial);
  const [status, setStatus] = useState<SheetStatus>('connecting');
  const [deleted, setDeleted] = useState(false);

  // Latest initial row, read only when the effect (re)starts for a new id.
  const initialRef = useRef(initial);
  initialRef.current = initial;
  // Mirror of the latest state, so save can capture previous values synchronously.
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    let cancelled = false;
    let wasLive = false;

    setState(initialRef.current);
    setDeleted(false);
    setStatus('connecting');

    async function refetch() {
      const { data, error } = await supabase.from('characters').select('*').eq('id', id).maybeSingle();
      if (cancelled || error) return;
      if (data) {
        setState(data as unknown as CharacterRow);
      } else {
        setDeleted(true);
      }
    }

    // Unique topic per effect run: the browser client is a singleton and a
    // channel with the same topic may still be 'leaving' (see useCampaignChat).
    const channel = supabase
      .channel(`character:${id}:${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'characters', filter: `id=eq.${id}` },
        (payload) => {
          const next = payload.new as unknown as Partial<CharacterRow>;
          setState((prev) => ({ ...prev, ...next }) as CharacterRow);
        },
      )
      // DELETE events carry only the primary key, so they cannot be filtered.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'characters' }, (payload) => {
        const removedId = (payload.old as { id?: string } | null)?.id;
        if (removedId === id) setDeleted(true);
      })
      .subscribe((subscribeStatus) => {
        if (cancelled) return;
        if (subscribeStatus === 'SUBSCRIBED') {
          const isReconnect = wasLive;
          wasLive = true;
          setStatus('live');
          if (isReconnect) void refetch();
        } else if (wasLive) {
          setStatus('reconnecting');
        }
      });

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [id, supabase]);

  const save = useCallback(
    async (patch: CharacterPatch): Promise<{ error: string | null }> => {
      const keys = Object.keys(patch) as (keyof CharacterRow)[];
      if (keys.length === 0) return { error: null };

      // Previous values of exactly the patched keys, so a failure does not
      // discard realtime updates that arrived for other keys meanwhile.
      const previous: Record<string, unknown> = {};
      for (const k of keys) previous[k] = stateRef.current[k];
      setState((prev) => ({ ...prev, ...patch }) as CharacterRow);
      // Keep the mirror in step synchronously so a second quick save on the same key sees this value.
      stateRef.current = { ...stateRef.current, ...patch } as CharacterRow;

      // An update the database ignored (for example filtered out by RLS) returns no rows.
      const { data, error } = await supabase.from('characters').update(patch).eq('id', id).select('id');
      if (error || !data || data.length === 0) {
        setState((prev) => ({ ...prev, ...previous }) as CharacterRow);
        stateRef.current = { ...stateRef.current, ...previous } as CharacterRow;
        return { error: ERR_SAVE };
      }
      return { error: null };
    },
    [id, supabase],
  );

  // After an id change the effect has not yet reset state; show the new row meanwhile.
  const character = state.id === id ? state : initial;
  return { character, status, deleted, save };
}
