"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Database } from "@/lib/database.types";
import type { CompendiumItemRow, CompendiumSpellRow } from "@/lib/compendium";
import { upsertById } from "@/lib/inventoryActions";
import { fetchItemsBySlugs, fetchSpellsBySlugs } from "@/lib/compendiumLookup";
import { toInventoryEntry, type InventoryEntry } from "@/lib/inventory";
import { useInventoryActions } from "@/lib/inventoryActions";
import { parseRollConfig, type RollConfig } from "@/lib/spells";
import { createClient } from "@/lib/supabase/client";

type Tables = Database["public"]["Tables"];
type SpellRow = Tables["character_spells"]["Row"];
type ItemRow = Tables["character_items"]["Row"];
type SlotRow = Tables["character_spell_slots"]["Row"];

export type Result = { error: string | null };
export type SpellEntry = {
  id: string;
  spell_slug: string;
  prepared: boolean;
  roll_config: RollConfig;
  created_at: string;
  spell: CompendiumSpellRow | null;
};
export type SlotState = Record<number, { max: number; used: number }>;
export type InventoryStatus = "connecting" | "live" | "reconnecting";

const ERR_SPELLS = "Could not load spells.";
const ERR_ITEMS = "Could not load items.";

function toSlotState(rows: SlotRow[]): SlotState {
  const out: SlotState = {};
  for (const r of rows) out[r.level] = { max: r.max, used: r.used };
  return out;
}

export function useCharacterInventory(args: {
  characterId: string;
  campaignId: string;
  userId: string;
  characterName: string;
}) {
  const { characterId, campaignId, userId, characterName } = args;
  const supabase = useMemo(() => createClient(), []);
  const [spellRows, setSpellRows] = useState<SpellRow[]>([]);
  const [itemRows, setItemRows] = useState<ItemRow[]>([]);
  const [slots, setSlots] = useState<SlotState>({});
  const [spellMap, setSpellMap] = useState<Map<string, CompendiumSpellRow>>(
    new Map(),
  );
  const [itemMap, setItemMap] = useState<Map<string, CompendiumItemRow>>(
    new Map(),
  );
  const [status, setStatus] = useState<InventoryStatus>("connecting");
  const [spellsError, setSpellsError] = useState<string | null>(null);
  const [itemsError, setItemsError] = useState<string | null>(null);

  // Synchronous mirrors, so writes capture previous values and realtime merges see the latest rows.
  const spellRowsRef = useRef<SpellRow[]>([]);
  const itemRowsRef = useRef<ItemRow[]>([]);
  const slotsRef = useRef<SlotState>({});
  const spellMapRef = useRef(spellMap);
  const itemMapRef = useRef(itemMap);
  // Incremented whenever the effect starts or stops; async work that began in an earlier run must not touch state.
  const genRef = useRef(0);

  const commitSpells = useCallback((rows: SpellRow[]) => {
    spellRowsRef.current = rows;
    setSpellRows(rows);
  }, []);
  const commitItems = useCallback((rows: ItemRow[]) => {
    itemRowsRef.current = rows;
    setItemRows(rows);
  }, []);
  const commitSlots = useCallback((next: SlotState) => {
    slotsRef.current = next;
    setSlots(next);
  }, []);

  // Resolves compendium rows for slugs not cached yet (one query per kind).
  const ensureCompendium = useCallback(
    async (spellSlugs: string[], itemSlugs: string[]) => {
      const gen = genRef.current;
      const missingSpells = [...new Set(spellSlugs)].filter(
        (s) => !spellMapRef.current.has(s),
      );
      const missingItems = [...new Set(itemSlugs)].filter(
        (s) => !itemMapRef.current.has(s),
      );
      const [spells, items] = await Promise.all([
        fetchSpellsBySlugs(supabase, missingSpells).catch(() => null),
        fetchItemsBySlugs(supabase, missingItems).catch(() => null),
      ]);
      if (genRef.current !== gen) return;
      if (spells && spells.size > 0) {
        spellMapRef.current = new Map([...spellMapRef.current, ...spells]);
        setSpellMap(spellMapRef.current);
      }
      if (items && items.size > 0) {
        itemMapRef.current = new Map([...itemMapRef.current, ...items]);
        setItemMap(itemMapRef.current);
      }
    },
    [supabase],
  );

  useEffect(() => {
    let cancelled = false;
    let wasLive = false;
    genRef.current += 1;

    const emptySpells = new Map<string, CompendiumSpellRow>();
    const emptyItems = new Map<string, CompendiumItemRow>();
    spellMapRef.current = emptySpells;
    itemMapRef.current = emptyItems;
    setSpellMap(emptySpells);
    setItemMap(emptyItems);
    commitSpells([]);
    commitItems([]);
    commitSlots({});
    setSpellsError(null);
    setItemsError(null);
    setStatus("connecting");

    async function loadAll() {
      const [spellsRes, itemsRes, slotsRes] = await Promise.all([
        supabase
          .from("character_spells")
          .select("*")
          .eq("character_id", characterId),
        supabase
          .from("character_items")
          .select("*")
          .eq("character_id", characterId)
          .order("created_at"),
        supabase
          .from("character_spell_slots")
          .select("*")
          .eq("character_id", characterId),
      ]);
      if (cancelled) return;
      if (spellsRes.error || !spellsRes.data) {
        setSpellsError(ERR_SPELLS);
      } else {
        setSpellsError(null);
        commitSpells(spellsRes.data);
      }
      if (itemsRes.error || !itemsRes.data) {
        setItemsError(ERR_ITEMS);
      } else {
        setItemsError(null);
        commitItems(itemsRes.data);
      }
      if (!slotsRes.error && slotsRes.data)
        commitSlots(toSlotState(slotsRes.data));
      await ensureCompendium(
        spellsRes.data?.map((r) => r.spell_slug) ?? [],
        itemsRes.data?.flatMap((r) => (r.item_slug ? [r.item_slug] : [])) ?? [],
      );
    }

    void loadAll();

    const filter = `character_id=eq.${characterId}`;
    // Unique topic per effect run (see useCampaignChat); DELETE events cannot be
    // filtered by column, so they are checked against the rows in memory.
    const channel = supabase
      .channel(`inventory:${characterId}:${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "character_spells",
          filter,
        },
        onSpell,
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "character_spells",
          filter,
        },
        onSpell,
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "character_spells" },
        (payload) => {
          const id = (payload.old as { id?: string } | null)?.id;
          if (id && spellRowsRef.current.some((r) => r.id === id))
            commitSpells(spellRowsRef.current.filter((r) => r.id !== id));
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "character_items", filter },
        onItem,
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "character_items", filter },
        onItem,
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "character_items" },
        (payload) => {
          const id = (payload.old as { id?: string } | null)?.id;
          if (id && itemRowsRef.current.some((r) => r.id === id))
            commitItems(itemRowsRef.current.filter((r) => r.id !== id));
        },
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "character_spell_slots",
          filter,
        },
        onSlot,
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "character_spell_slots",
          filter,
        },
        onSlot,
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "character_spell_slots" },
        (payload) => {
          const old = payload.old as Partial<SlotRow> | null;
          if (
            old?.character_id !== characterId ||
            typeof old.level !== "number"
          )
            return;
          if (!(old.level in slotsRef.current)) return;
          const next = { ...slotsRef.current };
          delete next[old.level];
          commitSlots(next);
        },
      )
      .subscribe((subscribeStatus) => {
        if (cancelled) return;
        if (subscribeStatus === "SUBSCRIBED") {
          const isReconnect = wasLive;
          wasLive = true;
          setStatus("live");
          if (isReconnect) void loadAll();
        } else if (wasLive) {
          setStatus("reconnecting");
        }
      });

    function onSpell(payload: { new: unknown }) {
      if (cancelled) return;
      const row = payload.new as SpellRow;
      commitSpells(upsertById(spellRowsRef.current, row));
      void ensureCompendium([row.spell_slug], []);
    }
    function onItem(payload: { new: unknown }) {
      if (cancelled) return;
      const row = payload.new as ItemRow;
      commitItems(upsertById(itemRowsRef.current, row));
      if (row.item_slug) void ensureCompendium([], [row.item_slug]);
    }
    function onSlot(payload: { new: unknown }) {
      if (cancelled) return;
      const row = payload.new as SlotRow;
      commitSlots({
        ...slotsRef.current,
        [row.level]: { max: row.max, used: row.used },
      });
    }

    return () => {
      cancelled = true;
      genRef.current += 1;
      void supabase.removeChannel(channel);
    };
  }, [
    characterId,
    supabase,
    commitSpells,
    commitItems,
    commitSlots,
    ensureCompendium,
  ]);

  const spells = useMemo<SpellEntry[]>(() => {
    const entries = spellRows.map((r) => ({
      id: r.id,
      spell_slug: r.spell_slug,
      prepared: r.prepared,
      roll_config: parseRollConfig(r.roll_config),
      created_at: r.created_at,
      spell: spellMap.get(r.spell_slug) ?? null,
    }));
    return entries.sort((a, b) => {
      if (!a.spell || !b.spell)
        return a.spell
          ? -1
          : b.spell
            ? 1
            : a.spell_slug.localeCompare(b.spell_slug);
      return (
        a.spell.level - b.spell.level ||
        a.spell.name.localeCompare(b.spell.name)
      );
    });
  }, [spellRows, spellMap]);

  const items = useMemo<InventoryEntry[]>(
    () =>
      [...itemRows]
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((r) =>
          toInventoryEntry(
            r,
            r.item_slug ? itemMap.get(r.item_slug) : undefined,
          ),
        ),
    [itemRows, itemMap],
  );
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const actions = useInventoryActions({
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
  });

  return {
    spells,
    items,
    slots,
    status,
    spellsError,
    itemsError,
    ...actions,
  };
}
