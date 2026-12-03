'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/lib/database.types';
import type { RangeKind } from '@/lib/attackRules';
import { damageTerms, type RollMode } from '@/lib/sheetRolls';

type Tables = Database['public']['Tables'];
export type AttackCardRow = Tables['combat_attacks']['Row'];
export type ResolutionRow = Tables['combat_attack_resolutions']['Row'];

export const CARDS_LIMIT = 40;
const ERR_ATTACK = 'Could not roll the attack. Try again.';
const ERR_RESOLVE = 'Could not apply it. Try again.';

export type DeclareInput = {
  attackerId: string;
  targetId: string;
  label: string;
  range: RangeKind;
  toHit: number;
  mode: RollMode;
  autoMode: RollMode;
  reasons: string[];
  damage: { type: string; dice: string; bonus: number }[];
  secret: boolean;
  /** Only for a target that is a player character, and only the GM may send it. */
  targetAc: number | null;
};

export type ResolveInput = {
  mode: 'full' | 'half' | 'none';
  amount: number;
  breakdown: { type: string; raw: number; applied: string; amount: number }[];
  show: 'none' | 'hit' | 'damage';
};

export function declareErrorText(message: string | undefined): string {
  const m = (message ?? '').toLowerCase();
  if (m.includes('target not visible')) return 'You cannot see that target.';
  if (m.includes('players cannot target')) return 'Players cannot target a character.';
  if (m.includes('not your character')) return 'You can only attack with your own character.';
  if (m.includes('invalid attack')) return 'That attack is not possible right now.';
  return ERR_ATTACK;
}

function mergeCard(list: AttackCardRow[], card: AttackCardRow): AttackCardRow[] {
  const next = list.some((c) => c.id === card.id) ? list.map((c) => (c.id === card.id ? { ...c, ...card } : c)) : [...list, card];
  return next.sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : 1));
}

/**
 * The attack cards of a campaign (what RLS lets this user read) and, for the GM only, the
 * resolutions. A player never subscribes to nor queries the resolutions table.
 */
export function useCombatAttacks({
  supabase,
  campaignId,
  isDm,
  withResolutions = isDm,
}: {
  supabase: SupabaseClient<Database>;
  campaignId: string;
  isDm: boolean;
  withResolutions?: boolean;
}) {
  const [cards, setCards] = useState<AttackCardRow[]>([]);
  const [resolutions, setResolutions] = useState<Record<string, ResolutionRow>>({});
  const cardsRef = useRef(cards);
  useEffect(() => {
    cardsRef.current = cards;
  });

  useEffect(() => {
    let cancelled = false;
    setCards([]);
    setResolutions({});
    async function load() {
      const c = await supabase
        .from('combat_attacks')
        .select('*')
        .eq('campaign_id', campaignId)
        .order('created_at', { ascending: false })
        .limit(CARDS_LIMIT);
      if (cancelled || c.error || !c.data) return;
      setCards((prev) => (c.data as AttackCardRow[]).reduce(mergeCard, prev));
      if (withResolutions) {
        const r = await supabase
          .from('combat_attack_resolutions')
          .select('*')
          .in('attack_id', (c.data as AttackCardRow[]).map((x) => x.id));
        if (cancelled || r.error || !r.data) return;
        setResolutions((prev) => {
          const next = { ...prev };
          for (const row of r.data as ResolutionRow[]) next[row.attack_id] = row;
          return next;
        });
      }
    }
    void load();

    let channel = supabase
      .channel(`attacks:${campaignId}:${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'combat_attacks', filter: `campaign_id=eq.${campaignId}` },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const id = (payload.old as { id?: string }).id;
            if (id) setCards((prev) => prev.filter((x) => x.id !== id));
            return;
          }
          setCards((prev) => mergeCard(prev, payload.new as AttackCardRow));
        },
      );
    if (withResolutions) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'combat_attack_resolutions', filter: `campaign_id=eq.${campaignId}` },
        (payload) => {
          if (payload.eventType === 'DELETE') return;
          const row = payload.new as ResolutionRow;
          setResolutions((prev) => ({ ...prev, [row.attack_id]: row }));
        },
      );
    }
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') void load();
    });
    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [supabase, campaignId, withResolutions]);

  const declare = useCallback(
    async (input: DeclareInput): Promise<{ error: string | null; card: AttackCardRow | null }> => {
      const parts = input.damage.flatMap((d) => {
        const terms = damageTerms(d.dice, d.bonus);
        return terms ? [{ type: d.type, terms }] : [];
      });
      const { data, error } = await supabase.rpc('combat_declare_attack', {
        p_attacker: input.attackerId,
        p_target: input.targetId,
        p_label: input.label,
        p_range: input.range,
        p_to_hit: Math.trunc(input.toHit),
        p_mode: input.mode,
        p_auto_mode: input.autoMode,
        p_reasons: input.reasons.slice(0, 8).map((r) => r.slice(0, 80)),
        p_damage: parts as unknown as Json,
        p_secret: input.secret,
        ...(input.targetAc !== null ? { p_target_ac: input.targetAc } : {}),
      });
      if (error || !data) return { error: declareErrorText(error?.message), card: null };
      const card = data as unknown as AttackCardRow;
      setCards((prev) => mergeCard(prev, card));
      return { error: null, card };
    },
    [supabase],
  );

  const resolve = useCallback(
    async (attackId: string, input: ResolveInput): Promise<{ error: string | null; hp: { hp: number; hp_max: number; hp_temp: number } | null }> => {
      const { data, error } = await supabase.rpc('combat_resolve_attack', {
        p_attack_id: attackId,
        p_mode: input.mode,
        p_amount: input.amount,
        p_breakdown: input.breakdown as unknown as Json,
        p_show: input.show,
      });
      if (error) return { error: ERR_RESOLVE, hp: null };
      const hp = data as unknown as { hp?: number; hp_max?: number; hp_temp?: number } | null;
      const now = new Date().toISOString();
      setCards((prev) =>
        prev.map((c) =>
          c.id === attackId
            ? {
                ...c,
                resolved_at: now,
                shown_kind: input.show === 'none' ? null : input.show,
                shown_amount: input.show === 'damage' ? (input.mode === 'none' ? 0 : input.amount) : null,
              }
            : c,
        ),
      );
      setResolutions((prev) => ({
        ...prev,
        [attackId]: {
          attack_id: attackId,
          campaign_id: campaignId,
          mode: input.mode,
          amount_applied: input.mode === 'none' ? 0 : input.amount,
          breakdown: input.breakdown as unknown as Json,
          hp_after: hp?.hp ?? null,
          hp_max: hp?.hp_max ?? null,
          hp_temp_after: hp?.hp_temp ?? null,
          resolved_by: '',
          created_at: now,
        },
      }));
      return {
        error: null,
        hp: hp && typeof hp.hp === 'number' ? { hp: hp.hp, hp_max: hp.hp_max ?? 0, hp_temp: hp.hp_temp ?? 0 } : null,
      };
    },
    [supabase, campaignId],
  );

  const showResult = useCallback(
    async (attackId: string, kind: 'none' | 'hit' | 'damage', amount: number | null): Promise<{ error: string | null }> => {
      const { error } = await supabase.rpc('combat_attack_show_result', {
        p_attack_id: attackId,
        p_kind: kind,
        ...(amount !== null ? { p_amount: amount } : {}),
      });
      if (error) return { error: ERR_RESOLVE };
      setCards((prev) =>
        prev.map((c) =>
          c.id === attackId
            ? { ...c, shown_kind: kind === 'none' ? null : kind, shown_amount: kind === 'damage' ? amount : null }
            : c,
        ),
      );
      return { error: null };
    },
    [supabase],
  );

  // "Clear log": the GM's delete is the only one RLS lets through.
  const clearCards = useCallback(async () => {
    const { error } = await supabase.from('combat_attacks').delete().eq('campaign_id', campaignId);
    if (!error) {
      setCards([]);
      setResolutions({});
    }
  }, [supabase, campaignId]);

  return { cards, resolutions, declare, resolve, showResult, clearCards, isDm };
}
