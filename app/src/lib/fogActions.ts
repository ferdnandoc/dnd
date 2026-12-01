import type { SupabaseClient } from '@supabase/supabase-js';

export const FOG_TOGGLE_ERROR = 'Could not change the fog. Try again.';

/** Turns the map's fog of war on or off. The one write used by Map settings and the toolbar. */
export async function saveFogEnabled(supabase: SupabaseClient, mapId: string, enabled: boolean): Promise<string | null> {
  const { error } = await supabase.from('maps').update({ fog_enabled: enabled }).eq('id', mapId);
  return error ? FOG_TOGGLE_ERROR : null;
}
