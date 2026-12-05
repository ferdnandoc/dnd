'use client';

import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';
import { recurringErrorText, type EffectRowInsert } from '@/lib/recurringDamage';
import type { AttackCardRow } from '@/lib/useCombatAttacks';

export type RecurringEffectRow = Database['public']['Tables']['combat_recurring_effects']['Row'];

const ERR_SAVE = 'Could not save the effect. Try again.';
const ERR_END = 'Could not end the effect. Try again.';

/**
 * The recurring damage effects of the fight. Everyone reads the rows RLS lets them see; only the GM
 * writes. Rolling goes through the server (combat_roll_recurring), which makes a card the GM confirms
 * like any other attack card. Nothing here applies damage.
 */
export function useRecurringEffects({
  supabase,
  campaignId,
  encounterId,
  round,
}: {
  supabase: SupabaseClient<Database>;
  campaignId: string;
  encounterId: string | null;
  round: number;
}) {
  const [effects, setEffects] = useState<RecurringEffectRow[]>([]);

  const load = useCallback(async () => {
    if (!encounterId) {
      setEffects([]);
      return;
    }
    const r = await supabase.from('combat_recurring_effects').select('*').eq('encounter_id', encounterId).order('created_at');
    if (!r.error && r.data) setEffects(r.data as RecurringEffectRow[]);
  }, [supabase, encounterId]);

  // The server removes expired effects when the round moves, and a deleted row may not reach the
  // realtime filter: read again whenever the round changes.
  useEffect(() => {
    void load();
  }, [load, round]);

  useEffect(() => {
    if (!encounterId) return;
    const channel = supabase
      .channel(`recurring:${campaignId}:${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'combat_recurring_effects', filter: `campaign_id=eq.${campaignId}` },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const id = (payload.old as { id?: string }).id;
            if (id) setEffects((prev) => prev.filter((e) => e.id !== id));
            return;
          }
          const row = payload.new as RecurringEffectRow;
          if (row.encounter_id !== encounterId) return;
          setEffects((prev) => (prev.some((e) => e.id === row.id) ? prev.map((e) => (e.id === row.id ? row : e)) : [...prev, row]));
        },
      );
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') void load();
    });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, campaignId, encounterId, load]);

  const add = useCallback(
    async (row: EffectRowInsert): Promise<{ error: string | null }> => {
      const { data, error } = await supabase
        .from('combat_recurring_effects')
        .insert(row as never)
        .select('*')
        .single();
      if (error || !data) return { error: ERR_SAVE };
      const saved = data as RecurringEffectRow;
      setEffects((prev) => (prev.some((e) => e.id === saved.id) ? prev : [...prev, saved]));
      return { error: null };
    },
    [supabase],
  );

  const end = useCallback(
    async (id: string): Promise<{ error: string | null }> => {
      const { error } = await supabase.from('combat_recurring_effects').delete().eq('id', id);
      if (error) return { error: ERR_END };
      setEffects((prev) => prev.filter((e) => e.id !== id));
      return { error: null };
    },
    [supabase],
  );

  /** Rolls one trigger on the server. Returns the card; the GM then confirms it in the attack feed. */
  const roll = useCallback(
    async (id: string): Promise<{ error: string | null; card: AttackCardRow | null }> => {
      const { data, error } = await supabase.rpc('combat_roll_recurring', { p_effect_id: id });
      if (error || !data) return { error: recurringErrorText(error?.message), card: null };
      // A one-shot effect is spent by the roll; read again to learn what is left.
      void load();
      return { error: null, card: data as unknown as AttackCardRow };
    },
    [supabase, load],
  );

  return { effects, add, end, roll, reload: load };
}
