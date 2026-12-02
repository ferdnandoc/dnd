import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';
import { describeFailureNow } from '@/lib/formMessages';

type Client = SupabaseClient<Database>;
type Failure = { code?: string | null; message?: string | null } | null | undefined;

/** The sentence shown when importing a library sheet into a campaign fails. Never the raw error. */
export function importFailureMessage(err: Failure, online = true): string {
  if (!online) return 'Could not import the character. You seem to be offline. Check your connection and try again.';
  if (err?.code === '42501' || /row-level security/i.test(err?.message ?? '')) {
    return 'Could not import the character. You can only import into a campaign you belong to.';
  }
  if (err?.code === 'P0002' || /library character not found/i.test(err?.message ?? '')) {
    return 'Could not import the character. It is no longer in your library. Reload the page.';
  }
  return 'Could not import the character. Try again, and if it keeps failing reload the page.';
}

/** Copies a library sheet into a campaign in one transaction. Returns the new campaign sheet id. */
export async function importToCampaign(
  supabase: Client,
  libraryId: string,
  campaignId: string,
): Promise<{ id: string } | { error: string }> {
  const { data, error } = await supabase.rpc('import_library_character', { p_library_id: libraryId, p_campaign_id: campaignId });
  if (error || typeof data !== 'string') {
    return { error: importFailureMessage(error ?? { code: null }, typeof navigator === 'undefined' ? true : navigator.onLine) };
  }
  return { id: data };
}

/** Deletes a library sheet. select() tells a real delete from one that RLS ignored. */
export async function deleteLibraryCharacter(supabase: Client, id: string): Promise<{ ok: true } | { error: string }> {
  const { data, error } = await supabase.from('library_characters').delete().eq('id', id).select('id');
  if (error || !data || data.length === 0) {
    return { error: describeFailureNow(error ?? { code: '42501' }, 'delete the character') };
  }
  return { ok: true };
}

/** The line under a character's name in lists: "Level 1 Wizard - Elf". */
export function libraryLine(c: { level: number; class: string | null; race: string | null }): string {
  return [`Level ${c.level}`, c.class, c.race].filter((p) => p && String(p).trim()).join(' - ');
}
