import {
  useCallback,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/database.types";
import type { CompendiumSpellRow } from "@/lib/compendium";
import {
  canAttune,
  clampSlotMax,
  planEquip,
  type InventoryEntry,
} from "@/lib/inventory";
import { suggestSpellRolls, type RollConfig } from "@/lib/spells";
import { applySpellOverride } from "@/lib/automationOverrides";
import type { Result, SlotState } from "@/lib/useCharacterInventory";

type Tables = Database["public"]["Tables"];
type SpellRow = Tables["character_spells"]["Row"];
type ItemRow = Tables["character_items"]["Row"];

const ERR_SAVE = "Could not save the change. Check your connection and try again.";
const ERR_NO_SLOT = "No spell slot available at that level.";
const ERR_ANNOUNCE = "Slot spent, but the message could not be posted.";

const OK: Result = { error: null };
const FAIL: Result = { error: ERR_SAVE };

export function upsertById<T extends { id: string }>(rows: T[], row: T): T[] {
  return rows.some((r) => r.id === row.id)
    ? rows.map((r) => (r.id === row.id ? { ...r, ...row } : r))
    : [...rows, row];
}

type Ref<T> = MutableRefObject<T>;
export type InventoryActionDeps = {
  supabase: SupabaseClient<Database>;
  characterId: string;
  campaignId: string;
  userId: string;
  characterName: string;
  spellRowsRef: Ref<SpellRow[]>;
  itemRowsRef: Ref<ItemRow[]>;
  slotsRef: Ref<SlotState>;
  spellMapRef: Ref<Map<string, CompendiumSpellRow>>;
  itemsRef: Ref<InventoryEntry[]>;
  genRef: Ref<number>;
  commitSpells: (rows: SpellRow[]) => void;
  commitItems: (rows: ItemRow[]) => void;
  commitSlots: (next: SlotState) => void;
  setSpellMap: Dispatch<SetStateAction<Map<string, CompendiumSpellRow>>>;
  ensureCompendium: (
    spellSlugs: string[],
    itemSlugs: string[],
  ) => Promise<void>;
};

export function useInventoryActions(d: InventoryActionDeps) {
  const {
    supabase,
    characterId,
    campaignId,
    userId,
    characterName,
    spellRowsRef,
    itemRowsRef,
    slotsRef,
    spellMapRef,
    itemsRef,
    genRef,
    commitSpells,
    commitItems,
    commitSlots,
    setSpellMap,
    ensureCompendium,
  } = d;

  // Optimistic patches with rollback of exactly the patched keys, so a failure
  // does not discard realtime updates for other keys that arrived meanwhile.
  const patchRows = useCallback(
    async <T extends { id: string }>(
      rowsRef: { current: T[] },
      commit: (rows: T[]) => void,
      changes: { id: string; patch: Partial<T> }[],
      run: (
        id: string,
        patch: Partial<T>,
      ) => PromiseLike<{ data: unknown[] | null; error: unknown }>,
    ): Promise<Result> => {
      const previous = changes.map(({ id, patch }) => {
        const row = rowsRef.current.find((r) => r.id === id) as
          | Record<string, unknown>
          | undefined;
        const old: Record<string, unknown> = {};
        for (const k of Object.keys(patch)) old[k] = row?.[k];
        return { id, old: old as Partial<T> };
      });
      const apply = (kind: "patch" | "revert") => {
        const next = rowsRef.current.map((r) => {
          const i = changes.findIndex((c) => c.id === r.id);
          return i < 0
            ? r
            : {
                ...r,
                ...(kind === "patch" ? changes[i].patch : previous[i].old),
              };
        });
        commit(next);
      };
      apply("patch");
      const gen = genRef.current;
      const results = await Promise.all(changes.map((c) => run(c.id, c.patch)));
      if (genRef.current !== gen) return OK;
      // An update the database ignored (for example by RLS) returns no rows.
      if (results.some((r) => r.error || !r.data || r.data.length === 0)) {
        apply("revert");
        return FAIL;
      }
      return OK;
    },
    [genRef],
  );

  const patchSpell = useCallback(
    (id: string, patch: Partial<SpellRow>) =>
      patchRows(spellRowsRef, commitSpells, [{ id, patch }], (rid, p) =>
        supabase.from("character_spells").update(p).eq("id", rid).select("id"),
      ),
    [patchRows, commitSpells, supabase],
  );
  const patchItems = useCallback(
    (changes: { id: string; patch: Partial<ItemRow> }[]) =>
      patchRows(itemRowsRef, commitItems, changes, (rid, p) =>
        supabase.from("character_items").update(p).eq("id", rid).select("id"),
      ),
    [patchRows, commitItems, supabase],
  );

  const addSpell = useCallback(
    async (spell: CompendiumSpellRow): Promise<Result> => {
      const roll_config = {
        ...applySpellOverride(spell.slug, suggestSpellRolls(spell)),
        confirmed: false,
      } as Json;
      const gen = genRef.current;
      const { data, error } = await supabase
        .from("character_spells")
        .insert({
          character_id: characterId,
          spell_slug: spell.slug,
          roll_config,
        })
        .select()
        .single();
      if (genRef.current !== gen) return OK;
      if (error || !data) return FAIL;
      if (!spellMapRef.current.has(spell.slug)) {
        spellMapRef.current = new Map(spellMapRef.current).set(
          spell.slug,
          spell,
        );
        setSpellMap(spellMapRef.current);
      }
      commitSpells(upsertById(spellRowsRef.current, data));
      return OK;
    },
    [supabase, characterId, commitSpells, genRef],
  );

  const removeSpell = useCallback(
    async (id: string): Promise<Result> => {
      const gen = genRef.current;
      const { error } = await supabase
        .from("character_spells")
        .delete()
        .eq("id", id);
      if (genRef.current !== gen) return OK;
      if (error) return FAIL;
      commitSpells(spellRowsRef.current.filter((r) => r.id !== id));
      return OK;
    },
    [supabase, commitSpells, genRef],
  );

  const addItem = useCallback(
    async (
      input:
        | { slug: string }
        | { customName: string; customNotes: string; quantity: number },
    ): Promise<Result> => {
      const insert: Tables["character_items"]["Insert"] =
        "slug" in input
          ? { character_id: characterId, item_slug: input.slug }
          : {
              character_id: characterId,
              custom_name: input.customName,
              custom_notes: input.customNotes,
              quantity: input.quantity,
            };
      const gen = genRef.current;
      const { data, error } = await supabase
        .from("character_items")
        .insert(insert)
        .select()
        .single();
      if (genRef.current !== gen) return OK;
      if (error || !data) return FAIL;
      commitItems(upsertById(itemRowsRef.current, data));
      if (data.item_slug) void ensureCompendium([], [data.item_slug]);
      return OK;
    },
    [supabase, characterId, commitItems, ensureCompendium, genRef],
  );

  const removeItem = useCallback(
    async (id: string): Promise<Result> => {
      const gen = genRef.current;
      const { error } = await supabase
        .from("character_items")
        .delete()
        .eq("id", id);
      if (genRef.current !== gen) return OK;
      if (error) return FAIL;
      commitItems(itemRowsRef.current.filter((r) => r.id !== id));
      return OK;
    },
    [supabase, commitItems, genRef],
  );

  const setPrepared = useCallback(
    (id: string, prepared: boolean) => patchSpell(id, { prepared }),
    [patchSpell],
  );
  const setRollConfig = useCallback(
    (id: string, config: RollConfig) =>
      patchSpell(id, { roll_config: config as Json }),
    [patchSpell],
  );

  const updateItem = useCallback(
    (
      id: string,
      patch: {
        quantity?: number;
        proficient?: boolean;
        bonus?: number;
        customNotes?: string;
      },
    ) => {
      const { customNotes, ...rest } = patch;
      const columns: Partial<ItemRow> = { ...rest };
      if (customNotes !== undefined) columns.custom_notes = customNotes;
      if (Object.keys(columns).length === 0) return Promise.resolve(OK);
      return patchItems([{ id, patch: columns }]);
    },
    [patchItems],
  );

  // Flags come from the rows ref, which patchRows updates synchronously, so
  // two quick toggles never plan against stale flags.
  const currentEntries = useCallback(
    (): InventoryEntry[] =>
      itemsRef.current.map((e) => {
        const row = itemRowsRef.current.find((r) => r.id === e.id);
        return row ? { ...e, equipped: row.equipped, attuned: row.attuned } : e;
      }),
    [itemsRef, itemRowsRef],
  );

  const setEquipped = useCallback(
    (id: string, equipped: boolean) =>
      patchItems(
        planEquip(currentEntries(), id, equipped).map((c) => ({
          id: c.id,
          patch: { equipped: c.equipped },
        })),
      ),
    [patchItems, currentEntries],
  );

  const setAttuned = useCallback(
    async (id: string, attuned: boolean): Promise<Result> => {
      if (attuned) {
        const check = canAttune(currentEntries(), id);
        if (!check.ok) return { error: check.error };
      }
      return patchItems([{ id, patch: { attuned } }]);
    },
    [patchItems, currentEntries],
  );

  const setSlotMax = useCallback(
    async (level: number, max: number): Promise<Result> => {
      const clamped = clampSlotMax(max, slotsRef.current[level]?.used ?? 0);
      const gen = genRef.current;
      // The database clamps used against its own stored value, so a stale
      // client copy of used can never undo a slot spent elsewhere.
      const { error } = await supabase.rpc("set_spell_slot_max", {
        p_character_id: characterId,
        p_level: level,
        p_max: clamped.max,
      });
      if (genRef.current !== gen) return OK;
      if (error) return FAIL;
      // Idempotent: take the stored row, like spendSlot.
      const { data } = await supabase
        .from("character_spell_slots")
        .select("*")
        .eq("character_id", characterId)
        .eq("level", level)
        .maybeSingle();
      if (genRef.current !== gen) return OK;
      commitSlots({
        ...slotsRef.current,
        [level]: data
          ? { max: data.max, used: data.used }
          : { max: clamped.max, used: Math.min(slotsRef.current[level]?.used ?? 0, clamped.max) },
      });
      return OK;
    },
    [supabase, characterId, commitSlots, genRef],
  );

  const spendSlot = useCallback(
    async (level: number): Promise<Result> => {
      const gen = genRef.current;
      const { error } = await supabase.rpc("spend_spell_slot", {
        p_character_id: characterId,
        p_level: level,
      });
      if (genRef.current !== gen) return OK;
      if (error) return { error: ERR_NO_SLOT };
      // Idempotent: take the stored value instead of incrementing, because the
      // realtime echo of this update may already have been applied.
      const { data } = await supabase
        .from("character_spell_slots")
        .select("*")
        .eq("character_id", characterId)
        .eq("level", level)
        .maybeSingle();
      if (genRef.current !== gen) return OK;
      if (data)
        commitSlots({
          ...slotsRef.current,
          [data.level]: { max: data.max, used: data.used },
        });
      return OK;
    },
    [supabase, characterId, commitSlots, genRef],
  );

  // Idempotent: setting used to 0 gives the same result whether or not the realtime echo came first.
  const restoreSlots = useCallback(async (): Promise<Result> => {
    const gen = genRef.current;
    const { error } = await supabase.rpc("restore_spell_slots", {
      p_character_id: characterId,
    });
    if (genRef.current !== gen) return OK;
    if (error) return FAIL;
    const next: SlotState = {};
    for (const [level, s] of Object.entries(slotsRef.current))
      next[Number(level)] = { ...s, used: 0 };
    commitSlots(next);
    return OK;
  }, [supabase, characterId, commitSlots, genRef]);

  const announceCast = useCallback(
    async (spellName: string, slotLevel: number): Promise<Result> => {
      const { error } = await supabase.from("chat_messages").insert({
        campaign_id: campaignId,
        author_user_id: userId,
        kind: "message",
        visibility: "public",
        body: `${characterName} casts ${spellName} (level ${slotLevel} slot)`,
      });
      return error ? { error: ERR_ANNOUNCE } : OK;
    },
    [supabase, campaignId, userId, characterName],
  );

  return {
    addSpell,
    removeSpell,
    setPrepared,
    setRollConfig,
    addItem,
    removeItem,
    updateItem,
    setEquipped,
    setAttuned,
    setSlotMax,
    spendSlot,
    restoreSlots,
    announceCast,
  };
}
