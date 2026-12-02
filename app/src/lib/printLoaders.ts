import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';
import { fetchItemsBySlugs, fetchSpellsBySlugs } from '@/lib/compendiumLookup';
import { libraryLookupSlugs, libraryToPrintSource, type LibraryRow } from '@/lib/creator/library';
import type { CompendiumItemInput } from '@/lib/inventory';
import type { PrintSource, PrintSpellInfo } from '@/lib/print/sheetPrint';

type Client = SupabaseClient<Database>;
type CharacterRow = Database['public']['Tables']['characters']['Row'];

/** Compendium names for the slugs of a sheet, in two queries. A failed lookup shows the slugs instead. */
async function lookups(supabase: Client, itemSlugs: string[], spellSlugs: string[]) {
  const [items, spells] = await Promise.all([
    fetchItemsBySlugs(supabase, itemSlugs).catch(() => new Map()),
    fetchSpellsBySlugs(supabase, spellSlugs).catch(() => new Map()),
  ]);
  const itemInfo = new Map<string, CompendiumItemInput>();
  for (const [slug, row] of items) itemInfo.set(slug, row);
  const spellInfo = new Map<string, PrintSpellInfo>();
  for (const [slug, row] of spells) {
    spellInfo.set(slug, { name: row.name, level: row.level, school: row.school, concentration: row.concentration, ritual: row.ritual });
  }
  return { itemInfo, spellInfo };
}

/** The printable source of a library sheet (its items and spells live in the row itself). */
export async function loadLibraryPrintSource(supabase: Client, row: LibraryRow): Promise<PrintSource> {
  const slugs = libraryLookupSlugs(row);
  const { itemInfo, spellInfo } = await lookups(supabase, slugs.items, slugs.spells);
  return libraryToPrintSource(row, itemInfo, spellInfo);
}

/** The printable source of a campaign character: the row plus its three child tables. */
export async function loadCampaignPrintSource(supabase: Client, c: CharacterRow): Promise<PrintSource> {
  const [itemsRes, spellsRes, slotsRes] = await Promise.all([
    supabase.from('character_items').select('*').eq('character_id', c.id).order('created_at'),
    supabase.from('character_spells').select('*').eq('character_id', c.id).order('created_at'),
    supabase.from('character_spell_slots').select('*').eq('character_id', c.id).order('level'),
  ]);
  const items = itemsRes.data ?? [];
  const spells = spellsRes.data ?? [];
  const { itemInfo, spellInfo } = await lookups(
    supabase,
    [...new Set(items.flatMap((i) => (i.item_slug ? [i.item_slug] : [])))],
    [...new Set(spells.map((s) => s.spell_slug))],
  );
  return {
    character: {
      ...c,
      race: c.race,
      armor_class_adjust: c.armor_class_adjust,
      hit_points_current: c.hit_points_current,
    },
    items,
    itemInfo,
    spells: spells.map((s) => ({ spell_slug: s.spell_slug, prepared: s.prepared })),
    spellInfo,
    slots: (slotsRes.data ?? []).map((s) => ({ level: s.level, max: s.max, used: s.used })),
  };
}
