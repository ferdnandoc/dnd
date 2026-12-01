'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CONDITIONS } from '@/lib/combat';
import { useEncounter } from '@/lib/useEncounter';
import { createClient } from '@/lib/supabase/client';
import type { MapRow, TokenRow } from '@/lib/types';
import { useBoardSync } from '@/lib/useBoardSync';
import { CompendiumPanel } from '@/components/compendium/CompendiumPanel';
import { useCompendiumBridge } from '@/components/compendium/CompendiumBridge';
import { MapBanners, PlayerBlankNotice } from './MapBanners';
import { mapBanners } from '@/lib/firstSession';
import { Board } from './Board';
import type { TokenCombatOverlay } from './TokenView';
import { InitiativeTracker } from './combat/InitiativeTracker';
import { CombatantPanel } from './combat/CombatantPanel';
import { EncounterBuilder } from './combat/EncounterBuilder';
import { MonsterStatblock } from './combat/MonsterStatblock';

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
  dmTools,
}: {
  map: MapRow;
  tokens: TokenRow[];
  isDm: boolean;
  userId: string;
  campaignId: string;
  mapImageUrl: string;
  tokenImageUrls: Record<string, string>;
  /** DM-only secondary forms (map settings, new token), kept in the side column. */
  dmTools?: ReactNode;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [map, setMap] = useState(initialMap);
  const [tokens, setTokens] = useState(initialTokens);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [statblockId, setStatblockId] = useState<string | null>(null);
  const [placement, setPlacement] = useState<{ onCell: (col: number, row: number) => void; onCancel: () => void } | null>(null);
  const [gridDims, setGridDims] = useState({ cols: 0, rows: 0 });
  const [toolsOpen, setToolsOpen] = useState(false);
  const [fogRequest, setFogRequest] = useState(0);
  const banners = mapBanners({
    isDm,
    tokens: tokens.length,
    fogEnabled: map.fog_enabled,
    revealedCells: map.fog_revealed_cells.length,
  });

  // Side column tabs: the table tools, and the compendium (mounted on first use, then kept so its search stays).
  const bridge = useCompendiumBridge();
  const [tab, setTab] = useState<'table' | 'compendium'>('table');
  const [compendiumUsed, setCompendiumUsed] = useState(false);
  const [addRequest, setAddRequest] = useState<{ slug: string; n: number } | null>(null);
  const sideRef = useRef<HTMLDivElement>(null);
  const request = bridge?.request ?? null;
  useEffect(() => {
    if (!request) return;
    setTab('compendium');
    setCompendiumUsed(true);
    // Below lg the side column sits under the board: bring the entry into view.
    sideRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [request]);

  function showTab(next: 'table' | 'compendium') {
    setTab(next);
    if (next === 'compendium') setCompendiumUsed(true);
  }

  function addToEncounter(slug: string) {
    setTab('table');
    setBuilderOpen(true);
    setAddRequest((prev) => ({ slug, n: (prev?.n ?? 0) + 1 }));
  }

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
    reloadTokens: () => {
      void reloadTokens();
      // A token entering/leaving the fog adds/removes its combatant for players.
      if (!isDm) encounter.reload();
    },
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
  const statblockCombatant = encounter.combatants.find((c) => c.id === statblockId) ?? null;
  const statblockMonster = statblockCombatant?.monsterSlug ? encounter.monsters[statblockCombatant.monsterSlug] : null;
  const hasTracker = isDm || encounter.encounter !== null;

  // The compendium tab is for everyone, so the side column is always there.
  const hasSide = true;

  // lg+: the board takes every pixel left of a fixed-width side column (17rem at lg, 20rem at xl, so a 1024 px tablet keeps the map above 60% of the width) and the
  // full height left by the page header. Below lg: board first (a fixed share
  // of the window height), side content stacked under it.
  return (
    <div
      className={`grid min-h-0 min-w-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-3 lg:grid-rows-[minmax(0,1fr)] ${
        hasSide ? 'lg:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_20rem]' : ''
      }`}
    >
      <div className="flex min-w-0 flex-col gap-2 lg:min-h-0">
        {isDm && (
          <MapBanners
            mapId={map.id}
            tokens={tokens.length}
            fogEnabled={map.fog_enabled}
            revealedCells={map.fog_revealed_cells.length}
            onAddTokens={() => {
              setTab('table');
              setToolsOpen(true);
              requestAnimationFrame(() => {
                const el = sideRef.current?.querySelector<HTMLElement>('#new-token-tools');
                el?.scrollIntoView({ block: 'nearest' });
                el?.querySelector<HTMLElement>('input,select')?.focus({ preventScroll: true });
              });
            }}
            onReveal={() => setFogRequest((n) => n + 1)}
            onStartCombat={() => {
              setTab('table');
              requestAnimationFrame(() => document.getElementById('start-combat-button')?.focus());
            }}
          />
        )}
        <div className="relative h-[70dvh] min-h-[20rem] min-w-0 flex-1 lg:h-auto lg:min-h-0">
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
          fogRequest={fogRequest}
        />
        {banners.playerBlank && <PlayerBlankNotice />}
        </div>
      </div>
      {hasSide && (
        <div ref={sideRef} className="min-h-0 min-w-0 space-y-3 lg:overflow-y-auto lg:pr-1">
          <div role="tablist" aria-label="Side panel" className="flex gap-1 rounded-md bg-zinc-900 p-1">
            {(
              [
                ['table', 'Table'],
                ['compendium', 'Compendium'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                id={`side-tab-${key}`}
                aria-selected={tab === key}
                aria-controls={`side-panel-${key}`}
                tabIndex={tab === key ? 0 : -1}
                onClick={() => showTab(key)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') showTab(key === 'table' ? 'compendium' : 'table');
                }}
                className={`min-h-10 flex-1 rounded px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                  tab === key ? 'bg-zinc-700 text-zinc-50' : 'text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div role="tabpanel" id="side-panel-table" aria-labelledby="side-tab-table" hidden={tab !== 'table'} className="space-y-3">
            {hasTracker && (
              <InitiativeTracker
                encounter={encounter}
                isDm={isDm}
                selectedTokenId={selectedId}
                onSelectToken={setSelectedId}
                onBuild={() => setBuilderOpen(true)}
              />
            )}
            {isDm && builderOpen && (
              <EncounterBuilder
                supabase={supabase}
                mapId={map.id}
                tokens={tokens}
                gridDims={gridDims}
                setPlacement={setPlacement}
                onClose={() => setBuilderOpen(false)}
                onCreated={encounter.reload}
                addRequest={addRequest}
              />
            )}
            {isDm && selectedCombatant && encounter.encounter && (
              <CombatantPanel
                key={selectedCombatant.id}
                encounter={encounter}
                combatant={selectedCombatant}
                statblockOpen={statblockId === selectedCombatant.id}
                onToggleStatblock={() => setStatblockId((id) => (id === selectedCombatant.id ? null : selectedCombatant.id))}
              />
            )}
            {isDm && statblockCombatant && statblockMonster && (
              <MonsterStatblock
                key={statblockCombatant.id}
                monster={statblockMonster}
                tokenLabel={statblockCombatant.label}
                campaignId={campaignId}
                onClose={() => setStatblockId(null)}
              />
            )}
            {dmTools && (
              <details
                id="new-token-tools"
                open={toolsOpen}
                onToggle={(e) => setToolsOpen(e.currentTarget.open)}
                className="rounded-md border border-zinc-800"
              >
                <summary className="flex min-h-10 cursor-pointer items-center px-3 text-sm font-medium text-zinc-300 hover:bg-zinc-900">
                  Map settings and new token
                </summary>
                <div className="space-y-3 p-2">{dmTools}</div>
              </details>
            )}
          </div>

          <div role="tabpanel" id="side-panel-compendium" aria-labelledby="side-tab-compendium" hidden={tab !== 'compendium'}>
            {compendiumUsed && <CompendiumPanel openRequest={request} isDm={isDm} onAddToEncounter={addToEncounter} />}
          </div>
        </div>
      )}
    </div>
  );
}
