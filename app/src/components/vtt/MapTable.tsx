'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { CONDITIONS } from '@/lib/combat';
import { useEncounter } from '@/lib/useEncounter';
import { createClient } from '@/lib/supabase/client';
import type { MapRow, TokenRow } from '@/lib/types';
import { useBoardSync } from '@/lib/useBoardSync';
import { Board } from './Board';
import type { TokenCombatOverlay } from './TokenView';
import { InitiativeTracker } from './combat/InitiativeTracker';
import { CombatantPanel } from './combat/CombatantPanel';
import { EncounterBuilder } from './combat/EncounterBuilder';

/**
 * Owns the state of the map page (map row, tokens, selection) so that
 * siblings of the board can share it. Behaviour is unchanged from when
 * Board held this state itself.
 */
export function MapTable({
  map: initialMap,
  tokens: initialTokens,
  isDm,
  userId,
  campaignId,
  mapImageUrl,
  tokenImageUrls,
}: {
  map: MapRow;
  tokens: TokenRow[];
  isDm: boolean;
  userId: string;
  campaignId: string;
  mapImageUrl: string;
  tokenImageUrls: Record<string, string>;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [map, setMap] = useState(initialMap);
  const [tokens, setTokens] = useState(initialTokens);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [placement, setPlacement] = useState<{ onCell: (col: number, row: number) => void; onCancel: () => void } | null>(null);
  const [gridDims, setGridDims] = useState({ cols: 0, rows: 0 });

  const encounter = useEncounter({ supabase, mapId: map.id, campaignId, userId, isDm, tokens });

  // Replaces the token list with what RLS lets this user read now (players
  // lose tokens under fog). A token being dragged keeps its local position.
  const reloadTokens = useCallback(async () => {
    const { data, error } = await supabase.from('tokens').select('*').eq('map_id', map.id).order('created_at');
    if (error || !data) return;
    const fresh = data as unknown as TokenRow[];
    setTokens((prev) => {
      const draggingId = draggingIdRef.current;
      const local = draggingId ? prev.find((t) => t.id === draggingId) : undefined;
      return local ? fresh.map((t) => (t.id === local.id ? { ...t, grid_col: local.grid_col, grid_row: local.grid_row } : t)) : fresh;
    });
  }, [supabase, map.id]);

  const { isLive, notifyTokensChanged } = useBoardSync({
    supabase,
    mapId: map.id,
    draggingIdRef,
    setTokens,
    setMap,
    isDm,
    reloadTokens: () => void reloadTokens(),
    onEncounterEvent: encounter.handleRealtime,
    onReconnect: encounter.reload,
  });

  const combatOverlay = useMemo(() => {
    const out: Record<string, TokenCombatOverlay> = {};
    const currentId = encounter.encounter?.current_combatant_id;
    for (const c of encounter.combatants) {
      out[c.tokenId] = {
        activeTurn: c.id === currentId,
        band: c.healthBand,
        hpFraction: isDm && c.hp && c.hp.max > 0 ? c.hp.current / c.hp.max : null,
        conditions: c.conditions.map((k) => CONDITIONS.find((x) => x.key === k)?.name.charAt(0) ?? '?'),
      };
    }
    return out;
  }, [encounter.combatants, encounter.encounter, isDm]);

  const selectedCombatant = encounter.combatants.find((c) => c.tokenId === selectedId) ?? null;
  const hasTracker = isDm || encounter.encounter !== null;

  return (
    <div className={hasTracker ? 'flex flex-col gap-4 lg:grid lg:grid-cols-[1fr_20rem] lg:items-start' : ''}>
      <Board
      map={map}
      setMap={setMap}
      tokens={tokens}
      setTokens={setTokens}
      isLive={isLive}
      onTokenMoved={notifyTokensChanged}
      draggingIdRef={draggingIdRef}
      selectedId={selectedId}
      onSelect={setSelectedId}
      isDm={isDm}
      userId={userId}
      mapImageUrl={mapImageUrl}
      tokenImageUrls={tokenImageUrls}
      combatOverlay={combatOverlay}
      placement={isDm ? placement : null}
      onGridDims={setGridDims}
    />
      {hasTracker && (
        <div className="space-y-3">
          <InitiativeTracker
            encounter={encounter}
            isDm={isDm}
            selectedTokenId={selectedId}
            onSelectToken={setSelectedId}
            onBuild={() => setBuilderOpen(true)}
          />
          {isDm && builderOpen && (
            <EncounterBuilder
              supabase={supabase}
              mapId={map.id}
              tokens={tokens}
              gridDims={gridDims}
              setPlacement={setPlacement}
              onClose={() => setBuilderOpen(false)}
              onCreated={encounter.reload}
            />
          )}
          {isDm && selectedCombatant && encounter.encounter && (
            <CombatantPanel key={selectedCombatant.id} encounter={encounter} combatant={selectedCombatant} />
          )}
        </div>
      )}
    </div>
  );
}
