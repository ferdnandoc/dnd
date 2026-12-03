import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';
import {
  CREATOR_PICK_CATEGORIES,
  alignmentOptions,
  allowedPackIds,
  buildOptions,
  type EntryName,
  type PackInfo,
  type PickLists,
} from '@/lib/characterOptions';

type Client = SupabaseClient<Database>;

const PAGE = 1000;

/**
 * Loads the species, class and background names the campaign may use, in four queries
 * (packs, this campaign's pack links, and one paged read of the three categories), never one per
 * option. The database already limits rows to packs the reader may read; the links narrow that
 * to this campaign when the reader can see them (the game master).
 */
export async function loadCharacterPickLists(supabase: Client, campaignId: string, isDm: boolean): Promise<PickLists> {
  const [packsRes, linksRes] = await Promise.all([
    supabase.from('compendium_packs').select('id, name, edition, visibility'),
    supabase.from('compendium_pack_campaigns').select('pack_id').eq('campaign_id', campaignId),
  ]);
  const packs = (packsRes.data ?? []) as PackInfo[];
  const linked = (linksRes.data ?? []).map((l) => l.pack_id);
  const allowed = allowedPackIds(packs, linked, isDm && !linksRes.error);

  const rows: (EntryName & { category: string })[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('compendium_entries')
      .select('name, edition, pack_id, category')
      .in('category', [...CREATOR_PICK_CATEGORIES])
      .order('category')
      .order('slug')
      .range(from, from + PAGE - 1);
    if (error || !data) break;
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  const of = (category: string) =>
    buildOptions(
      rows.filter((r) => r.category === category),
      packs,
      allowed,
    );
  return { race: of('species'), class: of('class'), background: of('background'), alignment: alignmentOptions() };
}

export const EMPTY_PICK_LISTS: PickLists = { race: [], class: [], background: [], alignment: alignmentOptions() };
