import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type {
  CompendiumItemRow,
  CompendiumMonsterRow,
  CompendiumSpellRow,
} from "@/lib/compendium";

export const SPELL_CLASSES = [
  "Bard",
  "Cleric",
  "Druid",
  "Paladin",
  "Ranger",
  "Sorcerer",
  "Warlock",
  "Wizard",
];

const SEARCH_LIMIT = 30;

type Client = SupabaseClient<Database>;

// ilike treats % and _ as wildcards and backslash as the escape character.
function likePattern(query: string): string {
  return `%${query.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export async function fetchSpellsBySlugs(
  supabase: Client,
  slugs: string[],
): Promise<Map<string, CompendiumSpellRow>> {
  const map = new Map<string, CompendiumSpellRow>();
  if (slugs.length === 0) return map;
  const { data, error } = await supabase
    .from("compendium_spells")
    .select("*")
    .in("slug", slugs);
  if (error) throw error;
  for (const row of data ?? []) map.set(row.slug, row);
  return map;
}

export async function fetchMonstersBySlugs(
  supabase: Client,
  slugs: string[],
): Promise<Map<string, CompendiumMonsterRow>> {
  const map = new Map<string, CompendiumMonsterRow>();
  if (slugs.length === 0) return map;
  const { data, error } = await supabase
    .from("compendium_monsters")
    .select("*")
    .in("slug", slugs);
  if (error) throw error;
  for (const row of data ?? []) map.set(row.slug, row);
  return map;
}

export async function fetchItemsBySlugs(
  supabase: Client,
  slugs: string[],
): Promise<Map<string, CompendiumItemRow>> {
  const map = new Map<string, CompendiumItemRow>();
  if (slugs.length === 0) return map;
  const { data, error } = await supabase
    .from("compendium_items")
    .select("*")
    .in("slug", slugs);
  if (error) throw error;
  for (const row of data ?? []) map.set(row.slug, row);
  return map;
}

export async function searchSpells(
  supabase: Client,
  f: { query: string; level: number | null; className: string | null },
): Promise<CompendiumSpellRow[]> {
  let q = supabase.from("compendium_spells").select("*");
  if (f.query.trim()) q = q.ilike("name", likePattern(f.query));
  if (f.level !== null) q = q.eq("level", f.level);
  if (f.className) q = q.contains("classes", [f.className]);
  const { data, error } = await q
    .order("level")
    .order("name")
    .limit(SEARCH_LIMIT);
  if (error) throw error;
  return data ?? [];
}

export async function searchMonsters(
  supabase: Client,
  f: { query: string; maxCr: number | null },
): Promise<CompendiumMonsterRow[]> {
  let q = supabase.from("compendium_monsters").select("*");
  if (f.query.trim()) q = q.ilike("name", likePattern(f.query));
  if (f.maxCr !== null) q = q.lte("challenge_rating_decimal", f.maxCr);
  const { data, error } = await q.order("name").limit(SEARCH_LIMIT);
  if (error) throw error;
  return data ?? [];
}

export async function searchItems(
  supabase: Client,
  f: { query: string; category: string | null },
): Promise<CompendiumItemRow[]> {
  let q = supabase.from("compendium_items").select("*");
  if (f.query.trim()) q = q.ilike("name", likePattern(f.query));
  if (f.category) q = q.eq("category", f.category);
  const { data, error } = await q.order("name").limit(SEARCH_LIMIT);
  if (error) throw error;
  return data ?? [];
}

// Faceted search, index search and single-entry reads live in lib/compendium/query.
export { PAGE_SIZE, fetchEntriesBySlugs, fetchEntry, fetchPacks, searchIndex, searchKind } from "./compendium/query";
