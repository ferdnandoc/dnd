import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';

type Client = SupabaseClient<Database>;
type Failure = { code?: string | null; message?: string | null } | null | undefined;

export type CampaignOption = { id: string; name: string };

/** The sentence shown when copying a sheet to another campaign fails. Never the raw error. */
export function copyFailureMessage(err: Failure, online = true): string {
  if (!online) return 'Could not copy the character. You seem to be offline. Check your connection and try again.';
  if (err?.code === '22023' || /already in this campaign/i.test(err?.message ?? '')) {
    return 'Could not copy the character. It is already in that campaign. Pick another one.';
  }
  if (err?.code === '42501' || /row-level security/i.test(err?.message ?? '')) {
    return 'Could not copy the character. You can only copy into a campaign you belong to.';
  }
  if (err?.code === 'P0002' || /character not found/i.test(err?.message ?? '')) {
    return 'Could not copy the character. Only the owner of a sheet can copy it. Reload the page.';
  }
  return 'Could not copy the character. Try again, and if it keeps failing reload the page.';
}

/** The campaigns a sheet can be copied to: every campaign the user belongs to except the sheet's own, by name. */
export function copyTargets(campaigns: CampaignOption[], currentCampaignId: string): CampaignOption[] {
  return campaigns
    .filter((c) => c.id !== currentCampaignId)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Copies a campaign sheet (items, spells, slots, macros) into another campaign in one transaction. */
export async function copyToCampaign(
  supabase: Client,
  characterId: string,
  campaignId: string,
): Promise<{ id: string } | { error: string }> {
  const { data, error } = await supabase.rpc('copy_character_to_campaign', {
    p_character_id: characterId,
    p_campaign_id: campaignId,
  });
  if (error || typeof data !== 'string') {
    return { error: copyFailureMessage(error ?? { code: null }, typeof navigator === 'undefined' ? true : navigator.onLine) };
  }
  return { id: data };
}
