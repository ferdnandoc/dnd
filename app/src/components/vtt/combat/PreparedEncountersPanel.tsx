'use client';

import { useEffect, useState } from 'react';
import { SectionToggle } from '@/components/ui/SectionToggle';
import { useCollapsed } from '@/components/ui/useCollapsed';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';
import { parseStartResult, skippedWarning, startErrorMessage } from '@/lib/adventureStart';
import {
  groupAdventureEncounters,
  tokenCountText,
  type AdventureEncounterGroup,
  type AdventureEncounterItem,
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
export function PreparedEncountersPanel({
  supabase,
  campaignId,
  currentMapId,
  onStarted,
  onDuplicate,
  foldedByDefault = false,
}: {
  supabase: SupabaseClient<Database>;
  campaignId: string;
  currentMapId: string;
  /** Called after an encounter was started on a map; the caller reloads the tracker and shows it. */
  onStarted: (mapId: string) => void;
  /** "Duplicate as prepared": the caller copies the encounter into a draft of the game master. */
  onDuplicate?: (adventureEncounterId: string) => void;
  /** Starts folded (a fight is on); a remembered choice of the game master wins. */
  foldedByDefault?: boolean;
}) {
  const { open: bodyOpen, toggle: toggleBody } = useCollapsed('prepared-encounters', !foldedByDefault);
  const [groups, setGroups] = useState<AdventureEncounterGroup[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [status, setStatus] = useState<{ id: string; tone: 'warn' | 'error' | 'ok'; text: string } | null>(null);

  async function start(item: AdventureEncounterItem) {
    if (busyId) return;
    setBusyId(item.id);
    setStatus(null);
    const { data, error } = await supabase.rpc('start_adventure_encounter', { p_adventure_encounter_id: item.id });
    setBusyId(null);
    const result = error ? null : parseStartResult(data);
    if (!result) {
      setStatus({ id: item.id, tone: 'error', text: startErrorMessage(error) });
      return;
    }
    const warning = skippedWarning(result.skipped);
    if (item.mapId !== currentMapId) {
      setStatus({ id: item.id, tone: 'ok', text: `Started on ${item.mapName ?? 'another map'}. Open that map to see the tracker. ${warning}`.trim() });
    } else if (warning) {
      setStatus({ id: item.id, tone: 'warn', text: warning });
    }
    onStarted(item.mapId);
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [enc, inst, maps] = await Promise.all([
        supabase
          .from('adventure_encounters')
          .select('id, install_id, map_id, key, name, difficulty, notes_md, token_keys')
          .eq('campaign_id', campaignId),
        supabase.from('adventure_installs').select('id, title').eq('campaign_id', campaignId),
        supabase.from('maps').select('id, name').eq('campaign_id', campaignId),
      ]);
      if (cancelled) return;
      if (enc.error || inst.error) {
        setFailed(true);
        return;
      }
      const mapNames: Record<string, string> = {};
      for (const m of maps.data ?? []) mapNames[m.id] = m.name;
      setGroups(groupAdventureEncounters((enc.data ?? []) as AdventureEncounterRow[], (inst.data ?? []) as AdventureInstallRow[], mapNames));    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [supabase, campaignId]);

  return (
    <section className="space-y-2 rounded-lg border border-line bg-ink p-3" aria-label="Prepared encounters">
      <SectionToggle level={2} title="Prepared encounters" open={bodyOpen} onToggle={toggleBody} controls="prepared-encounters-body" />
      <div id="prepared-encounters-body" className="space-y-2" hidden={!bodyOpen}>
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
                <button
                  type="button"
                  className="mt-1 rounded-md border border-line px-2 py-1 text-aux font-semibold text-bone disabled:opacity-50"
                  disabled={busyId !== null}
                  onClick={() => void start(e)}
                >
                  {busyId === e.id ? 'Starting...' : 'Start'}
                </button>
                {onDuplicate && (
                  <button
                    type="button"
                    className="ml-2 mt-1 rounded-md border border-line px-2 py-1 text-aux font-semibold text-bone disabled:opacity-50"
                    disabled={busyId !== null}
                    onClick={() => onDuplicate(e.id)}
                  >
                    Duplicate as prepared
                  </button>
                )}
                {status?.id === e.id && (
                  <p role={status.tone === 'error' ? 'alert' : 'status'} className={status.tone === 'error' ? 'text-aux text-red-400' : 'text-aux text-mist'}>
                    {status.text}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
      </div>
    </section>
  );
}
