'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/lib/database.types';
import { cardRollIds, rollStage } from '@/lib/dice3d/rollStage';
import type { RangeKind } from '@/lib/attackRules';
import { clampCritMin } from '@/lib/critRange';
import { attackDamageTerms, type RollMode } from '@/lib/sheetRolls';

type Tables = Database['public']['Tables'];
export type AttackCardRow = Tables['combat_attacks']['Row'];
export type ResolutionRow = Tables['combat_attack_resolutions']['Row'];
export type SaveRollRow = Tables['combat_attack_save_rolls']['Row'];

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
  /** The lowest natural roll that is a critical hit (15 to 19). Left out: only a 20 is. */
  critMin?: number;
};

export type ResolveInput = {
  mode: 'full' | 'half' | 'none';
  amount: number;
  breakdown: { type: string; raw: number; applied: string; amount: number }[];
  show: 'none' | 'hit' | 'damage';
};

export type DeclareSpellInput = {
  casterId: string;
  targetId: string;
  label: string;
  kind: 'attack' | 'save' | 'auto';
  toHit: number;
  mode: RollMode;
  autoMode: RollMode;
  reasons: string[];
  saveAbility: string | null;
  saveDc: number | null;
  halfOnSave: boolean;
  damage: { type: string; dice: string; bonus: number }[];
  slotLevel: number | null;
  condition: string | null;
  conditionRounds: number | null;
  secret: boolean;
  targetAc: number | null;
};

export type DeclareCastInput = {
  casterId: string;
  targetIds: string[];
  label: string;
  kind: 'save' | 'auto';
  saveAbility: string | null;
  saveDc: number | null;
  halfOnSave: boolean;
  damage: { type: string; dice: string; bonus: number }[];
  slotLevel: number | null;
  condition: string | null;
  conditionRounds: number | null;
  secret: boolean;
};

export type SaveRollResult = { success: boolean; natural: number | null; total: number | null; bonus: number; auto_fail: boolean };

export function spellErrorText(message: string | undefined): string {
  return (message ?? '').toLowerCase().includes('invalid spell') ? 'That spell is not possible right now.' : 'Could not cast the spell. Try again.';
}

export function declareErrorText(message: string | undefined): string {
  const m = (message ?? '').toLowerCase();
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
  const [saveRolls, setSaveRolls] = useState<Record<string, SaveRollRow>>({});
  const cardsRef = useRef(cards);
  useEffect(() => {
    cardsRef.current = cards;
  });

  useEffect(() => {
    let cancelled = false;
    setCards([]);
    setResolutions({});
    setSaveRolls({});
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
        const sr = await supabase
          .from('combat_attack_save_rolls')
          .select('*')
          .in('attack_id', (c.data as AttackCardRow[]).filter((x) => x.kind === 'save').map((x) => x.id));
        if (cancelled || sr.error || !sr.data) return;
        setSaveRolls((prev) => {
          const next = { ...prev };
          for (const row of sr.data as SaveRollRow[]) next[row.attack_id] = row;
          return next;
        });
      }
    }
    void load();

    const channel = supabase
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
          const row = payload.new as AttackCardRow;
          if (payload.eventType === 'INSERT') rollStage.expect(cardRollIds(row));
          setCards((prev) => mergeCard(prev, row));
          // The resolutions table is not published: the GM refetches it when its card changes.
          if (withResolutions && row.kind === 'save' && row.save_success !== null) {
            void supabase
              .from('combat_attack_save_rolls')
              .select('*')
              .eq('attack_id', row.id)
              .maybeSingle()
              .then((r) => {
                if (r.data) setSaveRolls((prev) => ({ ...prev, [row.id]: r.data as SaveRollRow }));
              });
          }
          if (withResolutions && row.resolved_at) {
            void supabase
              .from('combat_attack_resolutions')
              .select('*')
              .eq('attack_id', row.id)
              .maybeSingle()
              .then((r) => {
                if (r.data) setResolutions((prev) => ({ ...prev, [row.id]: r.data as ResolutionRow }));
              });
          }
        },
      );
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
        const terms = attackDamageTerms(d.dice, d.bonus);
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
        ...(input.critMin !== undefined && input.critMin < 20 ? { p_crit_min: clampCritMin(input.critMin) } : {}),
      });
      if (error || !data) return { error: declareErrorText(error?.message), card: null };
      const card = data as unknown as AttackCardRow;
      rollStage.expect(cardRollIds(card));
      setCards((prev) => mergeCard(prev, card));
      return { error: null, card };
    },
    [supabase],
  );

  const declareSpell = useCallback(
    async (input: DeclareSpellInput): Promise<{ error: string | null; card: AttackCardRow | null }> => {
      const parts = input.damage.flatMap((d) => {
        const terms = attackDamageTerms(d.dice, d.bonus);
        return terms ? [{ type: d.type, terms }] : [];
      });
      const { data, error } = await supabase.rpc('combat_declare_spell', {
        p_caster: input.casterId,
        p_target: input.targetId,
        p_label: input.label,
        p_kind: input.kind,
        p_range: 'ranged',
        p_to_hit: Math.trunc(input.toHit),
        p_mode: input.mode,
        p_auto_mode: input.autoMode,
        p_reasons: input.reasons.slice(0, 8).map((r) => r.slice(0, 80)),
        p_half_on_save: input.halfOnSave,
        p_damage: parts as unknown as Json,
        p_secret: input.secret,
        ...(input.saveAbility ? { p_save_ability: input.saveAbility } : {}),
        ...(input.saveDc !== null ? { p_save_dc: Math.trunc(input.saveDc) } : {}),
        ...(input.slotLevel !== null ? { p_slot_level: input.slotLevel } : {}),
        ...(input.condition ? { p_condition: input.condition, p_condition_rounds: input.conditionRounds ?? 10 } : {}),
        ...(input.targetAc !== null ? { p_target_ac: input.targetAc } : {}),
      });
      if (error || !data) return { error: spellErrorText(error?.message), card: null };
      const card = data as unknown as AttackCardRow;
      rollStage.expect(cardRollIds(card));
      setCards((prev) => mergeCard(prev, card));
      return { error: null, card };
    },
    [supabase],
  );

  // One cast at many targets: the server rolls the damage once and makes one card per target.
  const declareCast = useCallback(
    async (input: DeclareCastInput): Promise<{ error: string | null; cards: AttackCardRow[] }> => {
      const parts = input.damage.flatMap((d) => {
        const terms = attackDamageTerms(d.dice, d.bonus);
        return terms ? [{ type: d.type, terms }] : [];
      });
      const { data, error } = await supabase.rpc('combat_declare_cast', {
        p_caster: input.casterId,
        p_targets: input.targetIds,
        p_label: input.label,
        p_kind: input.kind,
        p_half_on_save: input.halfOnSave,
        p_damage: parts as unknown as Json,
        p_secret: input.secret,
        ...(input.saveAbility ? { p_save_ability: input.saveAbility } : {}),
        ...(input.saveDc !== null ? { p_save_dc: Math.trunc(input.saveDc) } : {}),
        ...(input.slotLevel !== null ? { p_slot_level: input.slotLevel } : {}),
        ...(input.condition ? { p_condition: input.condition, p_condition_rounds: input.conditionRounds ?? 10 } : {}),
      });
      if (error || !data) return { error: spellErrorText(error?.message), cards: [] };
      const cards = data as unknown as AttackCardRow[];
      rollStage.expect(cards.flatMap(cardRollIds));
      setCards((prev) => cards.reduce((acc, card) => mergeCard(acc, card), prev));
      return { error: null, cards };
    },
    [supabase],
  );

  // The GM rolls the target's saving throw. The total stays in the GM-only table.
  const rollSave = useCallback(
    async (attackId: string, bonus: number | null, mode: RollMode): Promise<{ error: string | null }> => {
      const { data, error } = await supabase.rpc('combat_roll_save', {
        p_attack_id: attackId,
        p_mode: mode,
        ...(bonus !== null ? { p_bonus: Math.trunc(bonus) } : {}),
      });
      if (error || !data) return { error: 'Could not roll the save. Try again.' };
      const r = data as unknown as SaveRollResult;
      setCards((prev) => prev.map((c) => (c.id === attackId ? { ...c, save_success: r.success, save_natural: r.natural } : c)));
      setSaveRolls((prev) => ({
        ...prev,
        [attackId]: { attack_id: attackId, campaign_id: campaignId, bonus: r.bonus, total: r.total, auto_fail: r.auto_fail, mode, created_at: new Date().toISOString() },
      }));
      return { error: null };
    },
    [supabase, campaignId],
  );

  const applyCondition = useCallback(
    async (attackId: string): Promise<{ error: string | null }> => {
      const { error } = await supabase.rpc('combat_apply_spell_condition', { p_attack_id: attackId });
      if (error) return { error: ERR_RESOLVE };
      setCards((prev) => prev.map((c) => (c.id === attackId ? { ...c, condition_applied_at: new Date().toISOString() } : c)));
      return { error: null };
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

  // The GM makes a secret card and its dice rolls public (the server flips the chat messages too).
  const publish = useCallback(
    async (attackId: string): Promise<{ error: string | null }> => {
      const { error } = await supabase.rpc('combat_attack_publish', { p_attack_id: attackId });
      if (error) return { error: 'Could not make the roll public. Try again.' };
      setCards((prev) => prev.map((c) => (c.id === attackId ? { ...c, visibility: 'public' } : c)));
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
      setSaveRolls({});
    }
  }, [supabase, campaignId]);

  // A card made by a database function the client called (recurring damage): show it at once.
  const pushCard = useCallback((card: AttackCardRow) => {
    rollStage.expect(cardRollIds(card));
    setCards((prev) => mergeCard(prev, card));
  }, []);

  return { cards, pushCard, resolutions, saveRolls, declare, declareSpell, declareCast, rollSave, applyCondition, resolve, showResult, publish, clearCards, isDm };
}
