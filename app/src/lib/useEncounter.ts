'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';
import type { CharacterRow, CombatantRow, CombatantStatsRow, EncounterRow, TokenRow } from '@/lib/types';
import type { CompendiumMonsterRow } from '@/lib/compendium';
import { fetchMonstersBySlugs } from '@/lib/compendiumLookup';
import type { EncounterRealtimeEvent } from '@/lib/useBoardSync';
import { combatHealthBand, parseConditions, type HealthBand } from '@/lib/combat';
import { createEncounterActions, type CombatantView } from '@/lib/encounterActions';
import { loadCharacterCombat } from '@/lib/characterCombat';
import { useRecurringEffects } from '@/lib/useRecurringEffects';
import { useCombatAttacks, type DeclareInput, type ResolveInput } from '@/lib/useCombatAttacks';

export type { CombatantView, Result } from '@/lib/encounterActions';

function toCombatantRow(raw: unknown): CombatantRow {
  const r = raw as CombatantRow;
  return { ...r, conditions: parseConditions(r.conditions), health_band: (r.health_band ?? null) as HealthBand | null };
}

/**
 * State and actions of the active encounter of a map. Loads on mount and on
 * reconnect, merges realtime events (already filtered by RLS), and keeps the
 * hit points of the characters in the fight fresh through a channel of its own.
 * Players never query the stats table nor the compendium, so monster numbers
 * never reach them.
 */
export function useEncounter({
  supabase,
  mapId,
  campaignId,
  userId,
  isDm,
  tokens,
}: {
  supabase: SupabaseClient<Database>;
  mapId: string;
  campaignId: string;
  userId: string;
  isDm: boolean;
  tokens: TokenRow[];
}) {
  const [encounter, setEncounter] = useState<EncounterRow | null>(null);
  const [rows, setRows] = useState<CombatantRow[]>([]);
  const [stats, setStatsMap] = useState<Record<string, CombatantStatsRow>>({});
  const [characters, setCharacters] = useState<Record<string, CharacterRow>>({});
  // null value: the slug has no row in the compendium
  const [monsters, setMonsters] = useState<Record<string, CompendiumMonsterRow | null>>({});
  const [rolling, setRolling] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});

  // Mirrors of the latest state for callbacks that must not go stale.
  const encounterRef = useRef(encounter);
  const monstersRef = useRef(monsters);
  const charactersRef = useRef(characters);
  const tokensRef = useRef(tokens);
  const loadSeq = useRef(0);
  useEffect(() => {
    encounterRef.current = encounter;
    monstersRef.current = monsters;
    charactersRef.current = characters;
    tokensRef.current = tokens;
  });

  const clear = useCallback(() => {
    loadSeq.current += 1;
    setEncounter(null);
    setRows([]);
    setStatsMap({});
    setRowErrors({});
    setRolling(null);
  }, []);

  const ensureRefs = useCallback(
    async (list: Pick<CombatantRow, 'character_id' | 'monster_slug'>[]) => {
      const charIds = [...new Set(list.map((r) => r.character_id).filter((x): x is string => !!x))].filter(
        (id) => !charactersRef.current[id],
      );
      const slugs = isDm
        ? [...new Set(list.map((r) => r.monster_slug).filter((x): x is string => !!x))].filter(
            (s) => !(s in monstersRef.current),
          )
        : [];
      if (charIds.length > 0) {
        const { data } = await supabase.from('characters').select('*').in('id', charIds);
        if (data) {
          setCharacters((prev) => {
            const next = { ...prev };
            for (const c of data as unknown as CharacterRow[]) next[c.id] = c;
            return next;
          });
        }
      }
      if (slugs.length > 0) {
        const found = await fetchMonstersBySlugs(supabase, slugs);
        // The ref is written now, not after the next render: addToken reads the monster right after this call
        // to give the combatant its hit points and armor class.
        monstersRef.current = { ...monstersRef.current, ...Object.fromEntries(slugs.map((slug) => [slug, found.get(slug) ?? null])) };
        setMonsters((prev) => {
          const next = { ...prev };
          for (const s of slugs) next[s] = found.get(s) ?? null;
          return next;
        });
      }
    },
    [supabase, isDm],
  );

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    const stale = () => seq !== loadSeq.current;
    const enc = await supabase
      .from('encounters')
      .select('*')
      .eq('map_id', mapId)
      .eq('status', 'active')
      .maybeSingle();
    if (stale()) return;
    if (enc.error) {
      setError('Could not load combat.');
      return;
    }
    if (!enc.data) {
      setError(null);
      setEncounter(null);
      setRows([]);
      setStatsMap({});
      return;
    }
    const encounterRow = enc.data as unknown as EncounterRow;
    const comb = await supabase.from('encounter_combatants').select('*').eq('encounter_id', encounterRow.id);
    if (stale()) return;
    if (comb.error) {
      setError('Could not load combat.');
      return;
    }
    const combatantRows = (comb.data ?? []).map(toCombatantRow);
    let statsById: Record<string, CombatantStatsRow> = {};
    if (isDm) {
      const st = await supabase.from('encounter_combatant_stats').select('*').eq('map_id', mapId);
      if (stale()) return;
      for (const s of (st.data ?? []) as unknown as CombatantStatsRow[]) statsById[s.combatant_id] = s;
    }
    await ensureRefs(combatantRows);
    if (stale()) return;
    setError(null);
    setEncounter(encounterRow);
    setRows(combatantRows);
    setStatsMap(statsById);
  }, [supabase, mapId, isDm, ensureRefs]);

  useEffect(() => {
    clear();
    void load();
    return () => {
      loadSeq.current += 1;
    };
  }, [clear, load]);

  const reload = useCallback(() => {
    void load();
  }, [load]);

  const handleRealtime = useCallback(
    (e: EncounterRealtimeEvent) => {
      const current = encounterRef.current;
      if (e.table === 'encounters') {
        const n = e.new as Partial<EncounterRow>;
        const oldId = (e.old as { id?: string }).id;
        if (e.eventType === 'DELETE') {
          if (oldId && oldId === current?.id) clear();
        } else if (current && n.id === current.id) {
          if (n.status === 'ended') clear();
          else setEncounter((prev) => (prev ? { ...prev, ...n } : prev));
        } else if (n.status === 'active' && n.map_id === mapId) {
          void load();
        }
        return;
      }
      if (e.table === 'encounter_combatants') {
        if (e.eventType === 'DELETE') {
          const id = (e.old as { id?: string }).id;
          if (id) setRows((prev) => (prev.some((r) => r.id === id) ? prev.filter((r) => r.id !== id) : prev));
          return;
        }
        const n = e.new as unknown as CombatantRow;
        if (!current || n.encounter_id !== current.id) return;
        const row = toCombatantRow(n);
        void ensureRefs([row]);
        setRows((prev) =>
          prev.some((r) => r.id === row.id) ? prev.map((r) => (r.id === row.id ? { ...r, ...row } : r)) : [...prev, row],
        );
        return;
      }
      // encounter_combatant_stats (only the DM ever receives these)
      if (!isDm) return;
      if (e.eventType === 'DELETE') {
        const id = (e.old as { combatant_id?: string }).combatant_id;
        if (id) setStatsMap((prev) => (id in prev ? Object.fromEntries(Object.entries(prev).filter(([k]) => k !== id)) : prev));
        return;
      }
      const s = e.new as unknown as CombatantStatsRow;
      setStatsMap((prev) => ({ ...prev, [s.combatant_id]: s }));
    },
    [clear, load, ensureRefs, mapId, isDm],
  );

  // Hit points of the characters in the fight arrive on their own channel.
  const characterIds = useMemo(
    () => [...new Set(rows.map((r) => r.character_id).filter((x): x is string => !!x))].sort(),
    [rows],
  );
  const characterKey = characterIds.join(',');
  useEffect(() => {
    if (characterKey === '') return;
    const channel = supabase
      .channel(`encounter-characters:${mapId}:${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'characters', filter: `id=in.(${characterKey})` },
        (payload) => {
          const next = payload.new as unknown as CharacterRow;
          setCharacters((prev) => ({ ...prev, [next.id]: { ...prev[next.id], ...next } }));
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, mapId, characterKey]);

  const combatants = useMemo<CombatantView[]>(() => {
    const sorted = [...rows].sort((a, b) => a.turn_order - b.turn_order || (a.id < b.id ? -1 : 1));
    return sorted.map((r) => {
      const token = tokens.find((t) => t.id === r.token_id);
      const character = r.character_id ? characters[r.character_id] : undefined;
      const isPc = r.character_id !== null || token?.kind === 'player';
      const isOwn = !!character && character.owner_user_id === userId;
      const st = stats[r.id];
      const monster = r.monster_slug ? monsters[r.monster_slug] : undefined;
      let hp: CombatantView['hp'] = null;
      if (r.character_id) {
        if ((isDm || isOwn) && character) {
          hp = { current: character.hit_points_current, max: character.hit_points_max, temp: character.hit_points_temp };
        }
      } else if (isDm && st) {
        hp = { current: st.hp, max: st.hp_max, temp: st.hp_temp };
      }
      return {
        id: r.id,
        tokenId: r.token_id,
        label: token?.label ?? '?',
        isPc,
        isOwn,
        monsterSlug: r.monster_slug,
        characterId: r.character_id,
        initiative: r.initiative,
        initiativeBonus: r.initiative_bonus,
        turnOrder: r.turn_order,
        conditions: r.conditions,
        exhaustion: r.exhaustion,
        cell: token ? { col: token.grid_col, row: token.grid_row, sizeCells: token.size_cells } : null,
        concentratingOn: r.character_id ? (character?.concentrating_on ?? null) : (r.concentrating_on ?? null),
        healthBand: r.health_band ?? (hp ? combatHealthBand(hp.current, hp.max, isPc) : null),
        hp,
        ac: isDm && !r.character_id && st ? st.ac : null,
        defenses:
          isDm && monster
            ? {
                resistances: monster.damage_resistances,
                immunities: monster.damage_immunities,
                vulnerabilities: monster.damage_vulnerabilities,
              }
            : null,
        unknownMonster: isDm && !!r.monster_slug && monster === null,
      };
    });
  }, [rows, tokens, characters, stats, monsters, userId, isDm]);

  const hiddenTurn =
    !!encounter &&
    encounter.round > 0 &&
    encounter.current_combatant_id !== null &&
    !rows.some((r) => r.id === encounter.current_combatant_id);

  const viewsRef = useRef(combatants);
  useEffect(() => {
    viewsRef.current = combatants;
  });

  // Attack cards: the public part for everyone, the confirmation data only for the GM.
  const attackData = useCombatAttacks({ supabase, campaignId, isDm });
  const recurring = useRecurringEffects({
    supabase,
    campaignId,
    encounterId: encounter?.id ?? null,
    round: encounter?.round ?? 0,
  });
  const attackCards = useMemo(
    () => (encounter ? attackData.cards.filter((c) => c.encounter_id === encounter.id).reverse() : []),
    [attackData.cards, encounter],
  );

  // The armor class of a character is computed from the sheet and its items, not stored: the GM's
  // client sends it when a monster attacks a character. The server ignores it from anyone else.
  const declareAttack = useCallback(
    async (input: Omit<DeclareInput, 'targetAc'>) => {
      const target = viewsRef.current.find((v) => v.id === input.targetId);
      let targetAc: number | null = null;
      if (isDm && target?.characterId) {
        const ch = charactersRef.current[target.characterId];
        if (ch) {
          try {
            targetAc = (await loadCharacterCombat(supabase, ch)).armorClass;
          } catch {
            targetAc = null;
          }
        }
      }
      return attackData.declare({ ...input, targetAc });
    },
    [attackData, isDm, supabase],
  );

  const resolveAttack = useCallback(
    async (attackId: string, input: ResolveInput) => {
      const card = attackData.cards.find((c) => c.id === attackId);
      const r = await attackData.resolve(attackId, input);
      if (r.error || !r.hp || !card?.target_combatant_id) return { error: r.error };
      const view = viewsRef.current.find((v) => v.id === card.target_combatant_id);
      if (view?.characterId) {
        setCharacters((prev) =>
          prev[view.characterId!]
            ? { ...prev, [view.characterId!]: { ...prev[view.characterId!], hit_points_current: r.hp!.hp, hit_points_max: r.hp!.hp_max, hit_points_temp: r.hp!.hp_temp } }
            : prev,
        );
      } else if (view) {
        setStatsMap((prev) => ({ ...prev, [view.id]: { ...prev[view.id], combatant_id: view.id, hp: r.hp!.hp, hp_max: r.hp!.hp_max, hp_temp: r.hp!.hp_temp } as CombatantStatsRow }));
      }
      if (view) setRows((prev) => prev.map((x) => (x.id === view.id ? { ...x, health_band: combatHealthBand(r.hp!.hp, r.hp!.hp_max, !!view.characterId) } : x)));
      return { error: null };
    },
    [attackData],
  );

  const actions = useMemo(
    () =>
      createEncounterActions({
        supabase,
        mapId,
        campaignId,
        getEncounter: () => encounterRef.current,
        getViews: () => viewsRef.current,
        getTokens: () => tokensRef.current,
        getCharacter: (id) => charactersRef.current[id],
        getMonster: (slug) => monstersRef.current[slug],
        ensureRefs,
        patchEncounter: (patch) => {
          // Keep the mirror in step so a quick second action sees this state.
          if (encounterRef.current) encounterRef.current = { ...encounterRef.current, ...patch };
          setEncounter((prev) => (prev ? { ...prev, ...patch } : prev));
        },
        patchCombatant: (id, patch) => setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r))),
        upsertCombatant: (row) =>
          setRows((prev) => (prev.some((r) => r.id === row.id) ? prev.map((r) => (r.id === row.id ? row : r)) : [...prev, row])),
        removeCombatant: (id) => setRows((prev) => prev.filter((r) => r.id !== id)),
        setStats: (id, s) =>
          setStatsMap((prev) => {
            if (s === null) return Object.fromEntries(Object.entries(prev).filter(([k]) => k !== id));
            return { ...prev, [id]: { ...prev[id], ...s } };
          }),
        patchCharacter: (id, patch) =>
          setCharacters((prev) => (prev[id] ? { ...prev, [id]: { ...prev[id], ...patch } } : prev)),
        setRolling,
        setRowError: (id, message) =>
          setRowErrors((prev) => {
            if (message === null) {
              if (!(id in prev)) return prev;
              return Object.fromEntries(Object.entries(prev).filter(([k]) => k !== id));
            }
            return { ...prev, [id]: message };
          }),
        clear,
        reload: load,
        toCombatantRow,
      }),
    [supabase, mapId, campaignId, ensureRefs, clear, load],
  );

  return {
    encounter,
    combatants,
    monsters,
    characters,
    hiddenTurn,
    rolling,
    error,
    rowErrors,
    handleRealtime,
    reload,
    recurring: {
      ...recurring,
      roll: async (id: string) => {
        const r = await recurring.roll(id);
        if (r.card) attackData.pushCard(r.card);
        return r;
      },
    },
    attacks: {
      cards: attackCards,
      resolutions: attackData.resolutions,
      saveRolls: attackData.saveRolls,
      declare: declareAttack,
      declareSpell: attackData.declareSpell,
      declareCast: attackData.declareCast,
      rollSave: attackData.rollSave,
      applyCondition: attackData.applyCondition,
      resolve: resolveAttack,
      showResult: attackData.showResult,
      publish: attackData.publish,
    },
    ...actions,
  };
}
