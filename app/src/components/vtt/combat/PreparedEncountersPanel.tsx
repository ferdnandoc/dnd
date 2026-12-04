'use client';

import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';
import {
  groupAdventureEncounters,
  tokenCountText,
  type AdventureEncounterGroup,
  type AdventureEncounterRow,
  type AdventureInstallRow,
} from '@/lib/adventureEncounterList';

/** Levels of the campaign characters (game master only: the sheets of every player are readable by the game master). */
export function useCampaignCharacterLevels(supabase: SupabaseClient<Database>, campaignId: string, enabled: boolean): number[] {
  const [levels, setLevels] = useState<number[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    supabase
      .from('characters')
      .select('level')
      .eq('campaign_id', campaignId)
      .then(({ data, error }) => {
        if (cancelled || error || !data) return;
        setLevels(data.map((r) => r.level));
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, campaignId, enabled]);
  return levels;
}

/**
 * Read-only list of the encounters of installed adventures, grouped by installation.
 * The tables are game master only (RLS), so the caller renders this panel for the game master alone.
 */
export function PreparedEncountersPanel({ supabase, campaignId }: { supabase: SupabaseClient<Database>; campaignId: string }) {
  const [groups, setGroups] = useState<AdventureEncounterGroup[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      // adventure_* tables are not in the generated types yet: read them through a loose client.
      const loose = supabase as unknown as SupabaseClient;
      const [enc, inst, maps] = await Promise.all([
        loose
          .from('adventure_encounters')
          .select('id, install_id, map_id, key, name, difficulty, notes_md, token_keys')
          .eq('campaign_id', campaignId),
        loose.from('adventure_installs').select('id, title').eq('campaign_id', campaignId),
        supabase.from('maps').select('id, name').eq('campaign_id', campaignId),
      ]);
      if (cancelled) return;
      if (enc.error || inst.error) {
        setFailed(true);
        return;
      }
      const mapNames: Record<string, string> = {};
      for (const m of maps.data ?? []) mapNames[m.id] = m.name;
      setGroups(groupAdventureEncounters((enc.data ?? []) as AdventureEncounterRow[], (inst.data ?? []) as AdventureInstallRow[], mapNames));
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [supabase, campaignId]);

  return (
    <section className="space-y-2 rounded-lg border border-line bg-ink p-3" aria-label="Prepared encounters">
      <h2 className="text-section">Prepared encounters</h2>
      <h3 className="text-body font-semibold">From adventures</h3>
      {failed && <p className="text-aux text-mist">Could not load the encounters of your adventures. Reload the page to try again.</p>}
      {!failed && groups === null && <p className="text-aux text-mist">Loading...</p>}
      {groups !== null && groups.length === 0 && (
        <p className="text-aux text-mist">No encounters from adventures yet. Install an adventure to see its encounters here.</p>
      )}
      {groups?.map((g) => (
        <div key={g.installId} className="space-y-1">
          <h4 className="text-aux font-semibold text-bone">{g.title}</h4>
          <ul className="space-y-1">
            {g.encounters.map((e) => (
              <li key={e.id} className="rounded-md border border-line px-2 py-1 text-aux">
                <p className="font-semibold text-bone">{e.name}</p>
                <p className="text-mist">
                  {e.difficulty ?? 'No difficulty'} - {e.mapName ?? 'Map not found'} - {tokenCountText(e.tokenCount)}
                </p>
                {e.notes && <p className="whitespace-pre-wrap text-mist">{e.notes}</p>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
