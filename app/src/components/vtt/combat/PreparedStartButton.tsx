'use client';

import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';
import { cryptoRng } from '@/lib/combat';
import { fetchMonstersBySlugs } from '@/lib/compendiumLookup';
import {
  ROLLED_HP_FAILED_MESSAGE,
  parseStartedEncounterId,
  planRolledHp,
  startErrorMessage,
} from '@/lib/preparedStart';
import { Button } from '@/components/ui/Button';
import type { PreparedDraft } from './PreparedDraftsPanel';

/**
 * Start button of one prepared encounter card. Calls start_prepared_encounter (the hidden tokens
 * of the draft become combatants and stay hidden), then, for hp_mode "rolled", overwrites the
 * average hit points the server wrote with rolled ones. Errors show inline.
 */
export function PreparedStartButton({
  supabase,
  draft,
  currentMapId,
  onStarted,
}: {
  supabase: SupabaseClient<Database>;
  draft: PreparedDraft;
  currentMapId: string;
  /** Called after a start; the caller reloads the tracker and shows it. */
  onStarted: (mapId: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);

  async function rollHp(encounterId: string, tokenIds: string[]): Promise<boolean> {
    if (tokenIds.length === 0) return true;
    const combatants = await supabase
      .from('encounter_combatants')
      .select('id, monster_slug')
      .eq('encounter_id', encounterId)
      .in('token_id', tokenIds);
    if (combatants.error) return false;
    const targets = (combatants.data ?? []).map((c) => ({ combatantId: c.id, monsterSlug: c.monster_slug }));
    const slugs = [...new Set(targets.flatMap((t) => (t.monsterSlug ? [t.monsterSlug] : [])))];
    const monsters = await fetchMonstersBySlugs(supabase, slugs);
    const plan = planRolledHp(targets, monsters, cryptoRng);
    const results = await Promise.all(
      plan.map((p) => supabase.from('encounter_combatant_stats').update({ hp: p.hp, hp_max: p.hp }).eq('combatant_id', p.combatantId)),
    );
    return results.every((r) => !r.error);
  }

  async function start() {
    if (busy) return;
    setBusy(true);
    setStatus(null);
    // The server releases the link rows at Start, so read the draft tokens first (only needed to roll).
    let tokenIds: string[] = [];
    if (draft.hp_mode === 'rolled') {
      const links = await supabase.from('prepared_encounter_tokens').select('token_id').eq('prepared_encounter_id', draft.id);
      if (links.error) {
        setBusy(false);
        setStatus({ tone: 'error', text: startErrorMessage(links.error) });
        return;
      }
      tokenIds = (links.data ?? []).map((l) => l.token_id);
    }
    const { data, error } = await supabase.rpc('start_prepared_encounter', { p_prepared_encounter_id: draft.id });
    const encounterId = error ? null : parseStartedEncounterId(data);
    if (!encounterId) {
      setBusy(false);
      setStatus({ tone: 'error', text: startErrorMessage(error) });
      return;
    }
    if (draft.hp_mode === 'rolled') {
      let ok = false;
      try {
        ok = await rollHp(encounterId, tokenIds);
      } catch {
        ok = false;
      }
      if (!ok) setStatus({ tone: 'info', text: ROLLED_HP_FAILED_MESSAGE });
    }
    setBusy(false);
    if (draft.map_id && draft.map_id !== currentMapId) {
      setStatus({ tone: 'info', text: 'Started. Open that map to see the tracker.' });
    }
    if (draft.map_id) onStarted(draft.map_id);
  }

  return (
    <>
      <Button loading={busy} disabled={busy} onClick={() => void start()}>
        {busy ? 'Starting...' : 'Start'}
      </Button>
      {status && (
        <p role={status.tone === 'error' ? 'alert' : 'status'} className={status.tone === 'error' ? 'w-full text-aux text-danger-soft' : 'w-full text-aux text-mist'}>
          {status.text}
        </p>
      )}
    </>
  );
}
