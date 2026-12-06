import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/lib/database.types';
import type { CharacterRow, CombatantRow, CombatantStatsRow, EncounterRow, TokenRow } from '@/lib/types';
import {
  clampExhaustion,
  combatHealthBand,
  initiativeBonusForMonster,
  moveInOrder,
  nextTurn,
  previousTurn,
  sortInitiative,
  toggleCondition as toggleConditionKey,
  turnSkipSet,
  type ConditionKey,
} from '@/lib/combat';
import { fetchMonstersBySlugs } from '@/lib/compendiumLookup';
import { planReinforcementOrder } from '@/lib/reinforcements';
import { selectInitiativeTargets, type InitiativeScope } from '@/lib/initiativeSelection';
import { canRollOwnInitiative, clampOwnInitiative } from '@/lib/ownInitiative';
import { d20Terms } from '@/lib/sheetRolls';
import { computeSheet, type SheetInput } from '@/lib/sheet';
import type { Term } from '@/lib/dice';
import type { CompendiumMonsterRow } from '@/lib/compendium';

export type Result = { error: string | null };
export type CombatantView = {
  id: string;
  tokenId: string;
  label: string;
  isPc: boolean;
  isOwn: boolean;
  monsterSlug: string | null;
  characterId: string | null;
  initiative: number | null;
  initiativeBonus: number;
  turnOrder: number;
  conditions: ConditionKey[];
  exhaustion: number;
  /** Where the token stands (top-left cell and side in cells), null while the token is unknown. */
  cell: { col: number; row: number; sizeCells: number } | null;
  /** Spell being concentrated on: from the sheet for characters, from the combatant row for monsters. */
  concentratingOn: string | null;
  healthBand: import('@/lib/combat').HealthBand | null;
  hp: { current: number; max: number; temp: number } | null;
  ac: number | null;
  defenses: import('@/lib/combat').Defenses | null;
  unknownMonster: boolean;
};

export const ERR_SAVE = 'Could not save. Check your connection and try again.';
export const ERR_START = 'Could not set up combat. Check your connection and try again.';
const OK: Result = { error: null };
const FAIL: Result = { error: ERR_SAVE };

type Hp = { hp: number; hp_max: number; hp_temp: number };

/** What the actions need from the hook. Getters read the latest state, setters update it. */
export type ActionContext = {
  supabase: SupabaseClient<Database>;
  mapId: string;
  campaignId: string;
  getEncounter: () => EncounterRow | null;
  getViews: () => CombatantView[];
  getTokens: () => TokenRow[];
  getCharacter: (id: string) => CharacterRow | undefined;
  getMonster: (slug: string) => CompendiumMonsterRow | null | undefined;
  ensureRefs: (rows: Pick<CombatantRow, 'character_id' | 'monster_slug'>[]) => Promise<void>;
  patchEncounter: (patch: Partial<EncounterRow>) => void;
  patchCombatant: (id: string, patch: Partial<CombatantRow>) => void;
  upsertCombatant: (row: CombatantRow) => void;
  removeCombatant: (id: string) => void;
  setStats: (id: string, stats: CombatantStatsRow | null) => void;
  patchCharacter: (id: string, patch: Partial<CharacterRow>) => void;
  setRolling: (r: { done: number; total: number } | null) => void;
  setRowError: (id: string, message: string | null) => void;
  clear: () => void;
  reload: () => Promise<void>;
  toCombatantRow: (raw: unknown) => CombatantRow;
};

function sheetInitiativeBonus(character: CharacterRow | undefined): number {
  return character ? computeSheet(character as unknown as SheetInput).initiative.total : 0;
}

function clampInt(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, Math.trunc(n)));
}

export function createEncounterActions(ctx: ActionContext) {
  const { supabase } = ctx;

  // Clears the row error before, sets it after a failed save.
  async function tracked(id: string, fn: () => Promise<Result>): Promise<Result> {
    ctx.setRowError(id, null);
    let result: Result;
    try {
      result = await fn();
    } catch {
      result = FAIL;
    }
    if (result.error) ctx.setRowError(id, result.error);
    return result;
  }

  async function saveOrder(
    entries: { id: string; initiative: number | null; bonus: number }[],
    order: string[],
  ): Promise<Result> {
    const enc = ctx.getEncounter();
    if (!enc) return FAIL;
    const payload = order.map((id, i) => {
      const e = entries.find((x) => x.id === id);
      return { id, initiative: e?.initiative ?? null, initiative_bonus: e?.bonus ?? 0, turn_order: Math.min(i, 999) };
    });
    return savePayload(enc.id, payload);
  }

  type OrderPayload = { id: string; initiative: number | null; initiative_bonus: number; turn_order: number }[];

  // Writes the given rows through combat_set_initiatives, with an optimistic update undone on failure.
  async function savePayload(encounterId: string, payload: OrderPayload): Promise<Result> {
    if (payload.length === 0) return OK;
    const views = new Map(ctx.getViews().map((v) => [v.id, v]));
    const previous = payload.map((p) => ({
      id: p.id,
      patch: {
        initiative: views.get(p.id)?.initiative ?? null,
        initiative_bonus: views.get(p.id)?.initiativeBonus ?? 0,
        turn_order: views.get(p.id)?.turnOrder ?? 0,
      },
    }));
    for (const p of payload) {
      ctx.patchCombatant(p.id, { initiative: p.initiative, initiative_bonus: p.initiative_bonus, turn_order: p.turn_order });
    }
    const { error } = await supabase.rpc('combat_set_initiatives', {
      p_encounter_id: encounterId,
      p_entries: payload as unknown as Json,
    });
    if (error) {
      for (const p of previous) ctx.patchCombatant(p.id, p.patch);
      return FAIL;
    }
    return OK;
  }

  const entriesOf = () =>
    ctx.getViews().map((v) => ({ id: v.id, initiative: v.initiative, bonus: v.initiativeBonus }));

  async function start(): Promise<Result> {
    const { error } = await supabase.rpc('open_encounter', { p_map_id: ctx.mapId });
    if (error) return { error: ERR_START };
    await ctx.reload();
    return OK;
  }

  /**
   * Rolls initiative for part of the fight. 'all' is the explicit "Roll all" shortcut and replaces
   * rolled values; every other scope keeps existing values unless overwrite is set.
   */
  async function rollInitiative(
    which: 'missing' | 'all' | InitiativeScope,
    overwrite: boolean = which === 'all',
  ): Promise<Result> {
    const views = ctx.getViews();
    const scope: InitiativeScope = typeof which === 'string' ? { kind: which } : which;
    const picked = new Set(selectInitiativeTargets(views, scope, overwrite).targets);
    const targets = views.filter((v) => picked.has(v.id));
    const rolled = new Map<string, { initiative: number; bonus: number }>();
    ctx.setRolling({ done: 0, total: targets.length });
    for (const [i, v] of targets.entries()) {
      ctx.setRowError(v.id, null);
      const bonus = v.isPc
        ? sheetInitiativeBonus(v.characterId ? ctx.getCharacter(v.characterId) : undefined)
        : v.monsterSlug && ctx.getMonster(v.monsterSlug)
          ? initiativeBonusForMonster(ctx.getMonster(v.monsterSlug)!)
          : 0;
      try {
        const { data, error } = await supabase.rpc('roll_dice', {
          p_campaign_id: ctx.campaignId,
          p_terms: d20Terms(bonus, 'normal') as Term[] as unknown as Json,
          p_label: `${v.label}: Initiative`,
          p_visibility: v.isPc ? 'public' : 'gm',
        });
        const total = (data as unknown as { roll?: { total?: number } | null } | null)?.roll?.total;
        if (error || typeof total !== 'number') throw new Error('roll');
        rolled.set(v.id, { initiative: clampInt(total, -50, 100), bonus: clampInt(bonus, -20, 30) });
      } catch {
        ctx.setRowError(v.id, `Could not roll initiative for ${v.label}.`);
      }
      ctx.setRolling({ done: i + 1, total: targets.length });
    }
    ctx.setRolling(null);
    if (rolled.size === 0) return OK;

    const entries = views.map((v) => {
      const r = rolled.get(v.id);
      return { id: v.id, initiative: r ? r.initiative : v.initiative, bonus: r ? r.bonus : v.initiativeBonus };
    });
    const order = sortInitiative(
      entries.map((e) => {
        const v = views.find((x) => x.id === e.id)!;
        return { id: e.id, initiative: e.initiative, bonus: e.bonus, isPc: v.isPc, label: v.label };
      }),
    );
    return saveOrder(entries, order);
  }

  /**
   * Reinforcements: rolls initiative only for the given new combatants (already in the fight) and
   * puts them in the order without touching the initiative or the relative order of the others.
   * The turn in progress follows the combatant id, so it does not move. Monster rolls are GM only.
   * Returns how many rolled.
   */
  async function rollReinforcements(ids: readonly string[]): Promise<Result & { rolled: number }> {
    const enc = ctx.getEncounter();
    const views = ctx.getViews();
    const added = views.filter((v) => ids.includes(v.id) && !v.isPc);
    if (!enc || added.length === 0) return { ...FAIL, rolled: 0 };
    const slugs = [...new Set(added.flatMap((v) => (v.monsterSlug && ctx.getMonster(v.monsterSlug) === undefined ? [v.monsterSlug] : [])))];
    const fetched = slugs.length > 0 ? await fetchMonstersBySlugs(supabase, slugs).catch(() => new Map<string, CompendiumMonsterRow>()) : new Map<string, CompendiumMonsterRow>();
    ctx.setRolling({ done: 0, total: added.length });
    const rolled: { id: string; label: string; initiative: number; bonus: number }[] = [];
    for (const [i, v] of added.entries()) {
      const monster = v.monsterSlug ? (ctx.getMonster(v.monsterSlug) ?? fetched.get(v.monsterSlug)) : undefined;
      const bonus = monster ? initiativeBonusForMonster(monster) : 0;
      try {
        const { data, error } = await supabase.rpc('roll_dice', {
          p_campaign_id: ctx.campaignId,
          p_terms: d20Terms(bonus, 'normal') as Term[] as unknown as Json,
          p_label: `${v.label}: Initiative`,
          p_visibility: 'gm',
        });
        const total = (data as unknown as { roll?: { total?: number } | null } | null)?.roll?.total;
        if (error || typeof total !== 'number') throw new Error('roll');
        rolled.push({ id: v.id, label: v.label, initiative: clampInt(total, -50, 100), bonus: clampInt(bonus, -20, 30) });
      } catch {
        ctx.setRowError(v.id, `Could not roll initiative for ${v.label}.`);
      }
      ctx.setRolling({ done: i + 1, total: added.length });
    }
    ctx.setRolling(null);
    if (rolled.length === 0) return { ...FAIL, rolled: 0 };

    const rolledIds = new Set(rolled.map((r) => r.id));
    const current = views
      .filter((v) => !rolledIds.has(v.id))
      .map((v) => ({ id: v.id, initiative: v.initiative, bonus: v.initiativeBonus, isPc: v.isPc, label: v.label, turnOrder: v.turnOrder }));
    const plan = planReinforcementOrder(
      current,
      rolled.map((r) => ({ id: r.id, initiative: r.initiative, bonus: r.bonus, isPc: false, label: r.label })),
    );
    const saved = await savePayload(enc.id, plan.changes);
    return { ...saved, rolled: saved.error ? 0 : rolled.length };
  }

  /**
   * A player rolls the initiative of their own character through the sheet bonus. The database
   * refuses it unless the sheet is theirs, the combat is still in setup and no value exists yet.
   */
  async function rollOwnInitiative(id: string): Promise<Result> {
    const enc = ctx.getEncounter();
    const v = ctx.getViews().find((x) => x.id === id);
    if (!enc || !v || !canRollOwnInitiative(enc.round, v)) return FAIL;
    return tracked(id, async () => {
      const bonus = sheetInitiativeBonus(v.characterId ? ctx.getCharacter(v.characterId) : undefined);
      const { data, error } = await supabase.rpc('roll_dice', {
        p_campaign_id: ctx.campaignId,
        p_terms: d20Terms(bonus, 'normal') as Term[] as unknown as Json,
        p_label: `${v.label}: Initiative`,
        p_visibility: 'public',
      });
      const total = (data as unknown as { roll?: { total?: number } | null } | null)?.roll?.total;
      if (error || typeof total !== 'number') return { error: `Could not roll initiative for ${v.label}.` };
      const r = clampOwnInitiative(total, bonus);
      const res = await supabase.rpc('combat_set_own_initiative', {
        p_combatant_id: id,
        p_initiative: r.initiative,
        p_initiative_bonus: r.bonus,
      });
      if (res.error) {
        await ctx.reload();
        return FAIL;
      }
      ctx.patchCombatant(id, { initiative: r.initiative, initiative_bonus: r.bonus });
      return OK;
    });
  }

  /** Starts round 1. Players may have rolled their own values, so the order is sorted first. */
  async function begin(): Promise<Result> {
    const enc = ctx.getEncounter();
    if (enc && enc.round === 0) {
      const views = ctx.getViews();
      const entries = entriesOf();
      const sorted = sortInitiative(entries.map((e) => {
        const v = views.find((x) => x.id === e.id)!;
        return { ...e, isPc: v.isPc, label: v.label };
      }));
      if (sorted.some((id, i) => id !== views[i]?.id)) {
        const saved = await saveOrder(entries, sorted);
        if (saved.error) return saved;
      }
    }
    return setTurn(nextTurn);
  }

  async function setInitiative(id: string, value: number | null): Promise<Result> {
    const views = ctx.getViews();
    const entries = entriesOf().map((e) =>
      e.id === id ? { ...e, initiative: value === null ? null : clampInt(value, -50, 100) } : e,
    );
    const order = sortInitiative(
      entries.map((e) => {
        const v = views.find((x) => x.id === e.id)!;
        return { ...e, isPc: v.isPc, label: v.label };
      }),
    );
    return tracked(id, () => saveOrder(entries, order));
  }

  async function move(id: string, dir: -1 | 1): Promise<Result> {
    const order = moveInOrder(
      ctx.getViews().map((v) => v.id),
      id,
      dir,
    );
    return tracked(id, () => saveOrder(entriesOf(), order));
  }

  async function setTurn(compute: typeof nextTurn): Promise<Result> {
    const enc = ctx.getEncounter();
    if (!enc) return FAIL;
    const views = ctx.getViews();
    const order = views.map((v) => v.id);
    const skip = turnSkipSet(views.map((v) => ({ id: v.id, isPc: v.isPc, healthBand: v.healthBand })));
    const next = compute(order, { round: enc.round, currentId: enc.current_combatant_id }, skip);
    if (next.round === enc.round && next.currentId === enc.current_combatant_id) return OK;
    const previous = { round: enc.round, current_combatant_id: enc.current_combatant_id };
    ctx.patchEncounter({ round: next.round, current_combatant_id: next.currentId });
    const { data, error } = await supabase
      .from('encounters')
      .update({ round: next.round, current_combatant_id: next.currentId })
      .eq('id', enc.id)
      .select('id');
    if (error || !data || data.length === 0) {
      ctx.patchEncounter(previous);
      return FAIL;
    }
    return OK;
  }

  async function end(): Promise<Result> {
    const enc = ctx.getEncounter();
    if (!enc) return FAIL;
    const { data, error } = await supabase
      .from('encounters')
      .update({ status: 'ended', ended_at: new Date().toISOString() })
      .eq('id', enc.id)
      .select('id');
    if (error || !data || data.length === 0) return FAIL;
    ctx.clear();
    return OK;
  }

  async function addToken(tokenId: string): Promise<Result> {
    const enc = ctx.getEncounter();
    const token = ctx.getTokens().find((t) => t.id === tokenId);
    if (!enc || !token) return FAIL;
    const turnOrder = Math.min(999, ctx.getViews().reduce((m, v) => Math.max(m, v.turnOrder), -1) + 1);
    const { data, error } = await supabase
      .from('encounter_combatants')
      .insert({
        encounter_id: enc.id,
        campaign_id: enc.campaign_id,
        map_id: enc.map_id,
        token_id: token.id,
        monster_slug: token.monster_slug,
        character_id: token.character_id,
        turn_order: turnOrder,
      })
      .select('*')
      .single();
    if (error || !data) return FAIL;
    const row = ctx.toCombatantRow(data);
    await ctx.ensureRefs([row]);
    ctx.upsertCombatant(row);
    const monster = row.monster_slug ? ctx.getMonster(row.monster_slug) : null;
    if (monster && monster.hit_points && monster.hit_points >= 1) {
      const hp = Math.min(10000, monster.hit_points);
      const ac = monster.armor_class !== null && monster.armor_class >= 0 && monster.armor_class <= 50 ? monster.armor_class : null;
      const stats = await supabase
        .from('encounter_combatant_stats')
        .insert({ combatant_id: row.id, campaign_id: enc.campaign_id, map_id: enc.map_id, hp, hp_max: hp, ac })
        .select('*')
        .single();
      if (stats.data) {
        ctx.setStats(row.id, stats.data as unknown as CombatantStatsRow);
        ctx.patchCombatant(row.id, { health_band: combatHealthBand(hp, hp, false) });
      }
    }
    return OK;
  }

  async function remove(id: string): Promise<Result> {
    return tracked(id, async () => {
      const { data, error } = await supabase.from('encounter_combatants').delete().eq('id', id).select('id');
      if (error || !data || data.length === 0) return FAIL;
      ctx.removeCombatant(id);
      return OK;
    });
  }

  // Applies a database function that returns {hp, hp_max, hp_temp} to the in-memory state.
  async function hpCall(
    id: string,
    fn: 'combat_apply_damage' | 'combat_apply_healing' | 'combat_set_temp_hp',
    arg: number,
  ): Promise<Result> {
    return tracked(id, async () => {
      const view = ctx.getViews().find((v) => v.id === id);
      if (!view || !Number.isInteger(arg)) return FAIL;
      const args =
        fn === 'combat_set_temp_hp' ? { p_combatant_id: id, p_value: arg } : { p_combatant_id: id, p_amount: arg };
      const { data, error } = await supabase.rpc(fn, args as never);
      const r = data as unknown as Hp | null;
      if (error || !r || typeof r.hp !== 'number') return FAIL;
      if (view.characterId) {
        ctx.patchCharacter(view.characterId, {
          hit_points_current: r.hp,
          hit_points_max: r.hp_max,
          hit_points_temp: r.hp_temp,
        });
      } else {
        const stats = { combatant_id: id, hp: r.hp, hp_max: r.hp_max, hp_temp: r.hp_temp };
        ctx.setStats(id, stats as unknown as CombatantStatsRow);
      }
      ctx.patchCombatant(id, { health_band: combatHealthBand(r.hp, r.hp_max, !!view.characterId) });
      return OK;
    });
  }

  /** Heals or gives temporary hit points through combat_heal_combatant (the server enforces the rules). */
  async function healCombatant(
    id: string,
    amount: number,
    opts: { temp?: boolean; revive?: boolean } = {},
  ): Promise<Result & { healed: number; tempGained: number; reason: 'dead' | null }> {
    const none = { healed: 0, tempGained: 0, reason: null } as const;
    const view = ctx.getViews().find((v) => v.id === id);
    if (!view || !Number.isInteger(amount) || amount < 0) return { ...FAIL, ...none };
    let healResult: { healed: number; tempGained: number; reason: 'dead' | null } = { ...none };
    const outcome = await tracked(id, async () => {
      const { data, error } = await supabase.rpc('combat_heal_combatant', {
        p_combatant_id: id,
        p_amount: amount,
        p_temp: opts.temp === true,
        p_revive: opts.revive === true,
      });
      const r = data as unknown as (Hp & { healed?: number; temp_gained?: number; reason?: string | null }) | null;
      if (error || !r || typeof r.hp !== 'number') return FAIL;
      if (view.characterId) {
        ctx.patchCharacter(view.characterId, { hit_points_current: r.hp, hit_points_max: r.hp_max, hit_points_temp: r.hp_temp });
      } else {
        ctx.setStats(id, { combatant_id: id, hp: r.hp, hp_max: r.hp_max, hp_temp: r.hp_temp } as unknown as CombatantStatsRow);
      }
      ctx.patchCombatant(id, { health_band: combatHealthBand(r.hp, r.hp_max) });
      healResult = { healed: r.healed ?? 0, tempGained: r.temp_gained ?? 0, reason: r.reason === 'dead' ? 'dead' : null };
      return OK;
    });
    return { ...outcome, ...healResult };
  }

  async function setStats(id: string, s: { hpMax: number; hp: number; ac: number | null }): Promise<Result> {
    const enc = ctx.getEncounter();
    const view = ctx.getViews().find((v) => v.id === id);
    const valid =
      Number.isInteger(s.hpMax) &&
      Number.isInteger(s.hp) &&
      s.hpMax >= 1 &&
      s.hpMax <= 10000 &&
      s.hp >= 0 &&
      s.hp <= s.hpMax &&
      (s.ac === null || (Number.isInteger(s.ac) && s.ac >= 0 && s.ac <= 50));
    if (!enc || !view || view.isPc || !valid) return { error: ERR_SAVE };
    return tracked(id, async () => {
      const { data, error } = await supabase
        .from('encounter_combatant_stats')
        .upsert(
          { combatant_id: id, campaign_id: enc.campaign_id, map_id: enc.map_id, hp: s.hp, hp_max: s.hpMax, ac: s.ac },
          { onConflict: 'combatant_id' },
        )
        .select('*')
        .single();
      if (error || !data) return FAIL;
      ctx.setStats(id, data as unknown as CombatantStatsRow);
      ctx.patchCombatant(id, { health_band: combatHealthBand(s.hp, s.hpMax, false) });
      return OK;
    });
  }

  // Optimistic update of one combatant column, reverted on failure.
  async function patchColumn(id: string, patch: Partial<CombatantRow>, previous: Partial<CombatantRow>): Promise<Result> {
    return tracked(id, async () => {
      ctx.patchCombatant(id, patch);
      const { data, error } = await supabase
        .from('encounter_combatants')
        .update(patch as never)
        .eq('id', id)
        .select('id');
      if (error || !data || data.length === 0) {
        ctx.patchCombatant(id, previous);
        return FAIL;
      }
      return OK;
    });
  }

  return {
    start,
    rollInitiative,
    rollReinforcements,
    setInitiative,
    move,
    begin,
    rollOwnInitiative,
    next: () => setTurn(nextTurn),
    previous: () => setTurn(previousTurn),
    end,
    addToken,
    remove,
    damage: (id: string, amount: number) => hpCall(id, 'combat_apply_damage', amount),
    heal: (id: string, amount: number) => hpCall(id, 'combat_apply_healing', amount),
    healCombatant,
    setTempHp: (id: string, value: number) => hpCall(id, 'combat_set_temp_hp', value),
    setStats,
    toggleCondition: (id: string, key: ConditionKey) => {
      const v = ctx.getViews().find((x) => x.id === id);
      if (!v) return Promise.resolve(FAIL);
      return patchColumn(id, { conditions: toggleConditionKey(v.conditions, key) }, { conditions: v.conditions });
    },
    /** GM only (RLS). Monsters and NPCs; characters keep it on the sheet. */
    setConcentration: (id: string, spell: string | null) => {
      const v = ctx.getViews().find((x) => x.id === id);
      if (!v || v.characterId) return Promise.resolve(FAIL);
      const clean = spell === null ? null : spell.trim().slice(0, 80) || null;
      return patchColumn(id, { concentrating_on: clean }, { concentrating_on: v.concentratingOn });
    },
    setExhaustion: (id: string, level: number) => {
      const v = ctx.getViews().find((x) => x.id === id);
      if (!v) return Promise.resolve(FAIL);
      return patchColumn(id, { exhaustion: clampExhaustion(level) }, { exhaustion: v.exhaustion });
    },
  };
}
