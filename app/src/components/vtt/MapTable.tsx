'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { buttonClasses } from '@/components/ui/styles';
import { CONDITIONS } from '@/lib/combat';
import { useEncounter } from '@/lib/useEncounter';
import { createClient } from '@/lib/supabase/client';
import type { MapRow, TokenRow } from '@/lib/types';
import { useBoardSync } from '@/lib/useBoardSync';
import { useMapLights } from '@/lib/useMapLights';
import { useMapWalls } from '@/lib/useMapWalls';
import { lightBlocksFor, sightTestsFor } from '@/lib/walls';
import { useWallsTool } from './vision/WallsTool';
import { useOverlaysTool } from './OverlaysTool';
import { CompendiumPanel } from '@/components/compendium/CompendiumPanel';
import { useCompendiumBridge } from '@/components/compendium/CompendiumBridge';
import { MapBanners, PlayerBlankNotice } from './MapBanners';
import { MapControlBar } from './MapControlBar';
import { TokenPanel } from './TokenPanel';
import { TokenVisionPanel } from './vision/TokenVisionPanel';
import { LightsPanel } from './vision/LightsPanel';
import { TokenCreateForm, type CompendiumMonsterOption, type NewTokenDraft } from '@/components/TokenCreateForm';
import { BookPanel } from './book/BookPanel';
import { PlayerSheetPanel } from './sheet/PlayerSheetPanel';
import {
  isSheetShortcut,
  SHEET_SHORTCUT_LABEL,
  sheetCharactersFor,
  sheetViewer,
  showSheetTab,
  sideColumnClasses,
  type SheetOption,
} from '@/lib/sheetTab';
import { SceneNotesPanel } from './book/SceneNotesPanel';
import { CompendiumMarkdown } from '@/components/compendium/CompendiumMarkdown';
import { useCollapsed } from '@/components/ui/useCollapsed';
import type { BookOpenRequest, BookPanelData } from './book/types';
import { MapSettingsForm } from '@/components/MapSettingsForm';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TOKEN_ERRORS } from '@/lib/tokenActions';
import { findFreeCell } from '@/lib/tokenPlacement';
import { tokenCellsForSize } from '@/lib/compendium';
import { mapBanners } from '@/lib/firstSession';
import type { CellRef } from '@/lib/measure';
import { Board, type BoardPlacement } from './Board';
import type { TokenCombatOverlay } from './TokenView';
import { usePublishEncounter } from './combat/EncounterBridge';
import { InitiativeTracker } from './combat/InitiativeTracker';
import { CombatantPanel } from './combat/CombatantPanel';
import { SpellWallsProvider } from './combat/SpellWallsContext';
import { EncounterBuilder } from './combat/EncounterBuilder';
import { reinforcementDoneText } from '@/lib/reinforcements';
import { PreparedDraftsPanel } from './combat/PreparedDraftsPanel';
import { PreparedStartButton } from './combat/PreparedStartButton';
import { PreparedEncountersPanel,useCampaignCharacterLevels } from './combat/PreparedEncountersPanel';
import { hiddenMonsterTokenIds } from '@/lib/combatFlow';
import { setTokenVisibility } from '@/lib/tokenActions';
import { computeLightGrid, computePerceptionFine, computeVision } from '@/lib/vision';
import { lightBlurFactor } from '@/lib/visionLook';
import {
  lightSourcesFrom,
  viewLookOf,
  lightsVisibleAsPlayer,
  observerOf,
  observersFor,
  playerTokenView,
  previewTokenView,
  targetsFrom,
  tokensVisibleAsPlayer,
  viewAsOptions,
  visionSummary,
} from '@/lib/visionInputs';
import { paintDm, paintPlayer, paintPreview } from '@/lib/visionPaint';
import { useMoveApproval } from './useMoveApproval';

/** Samples per map square for the painted circles of dynamic vision (the rules use the map grid). */
const PAINT_SUB = 4;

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
  book = null,
  sheetCharacters = [],
  dmTools,
}: {
  map: MapRow;
  tokens: TokenRow[];
  isDm: boolean;
  userId: string;
  campaignId: string;
  mapImageUrl: string;
  tokenImageUrls: Record<string, string>;
  /** The installed Book(s) of the campaign. Only the game master's page passes it; null for a player. */
  book?: BookPanelData | null;
  /** Characters the user can read (id, name, owner): own sheets for a player, every sheet for the game master. */
  sheetCharacters?: SheetOption[];
  /** Game master data for the new-token form and the owner pickers. */
  dmTools?: {
    isAdmin: boolean;
    players: { user_id: string; display_name: string }[];
    monsterOptions: CompendiumMonsterOption[];
    characterOptions: { id: string; name: string; owner_user_id: string }[];
  } | null;
}) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [map, setMap] = useState(initialMap);
  // Signed URLs of an installed adventure last one hour: ask the server for fresh ones at 50 minutes.
  const privateImages = initialMap.image_bucket === 'adventure-assets';
  useEffect(() => {
    if (!privateImages) return;
    const id = window.setInterval(() => router.refresh(), 50 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [privateImages, router]);
  // Hiding a map is not retroactive for a player who already loaded it. When the tab gets focus
  // again a player asks the database whether this map is still readable; if not (the game master
  // hid or deleted it) the board is replaced by a friendly message instead of stale content.
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (isDm) return;
    let cancelled = false;
    async function check() {
      if (document.visibilityState === 'hidden') return;
      const { data, error } = await supabase.from('maps').select('id').eq('id', initialMap.id).maybeSingle();
      if (!cancelled && !error && !data) setGone(true);
    }
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [isDm, supabase, initialMap.id]);
  const [tokens, setTokens] = useState(initialTokens);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  // The builder adds reinforcements to a combat in progress; their initiative is rolled once they show in the tracker.
  const [duplicateRequest, setDuplicateRequest] = useState<{ adventureEncounterId: string; n: number } | null>(null);
  const [reinforceMode, setReinforceMode] = useState(false);
  const [pendingReinforcements, setPendingReinforcements] = useState<string[] | null>(null);
  const characterLevels = useCampaignCharacterLevels(supabase, campaignId, isDm);
  const [placement, setPlacement] = useState<BoardPlacement | null>(null);
  // The area spell being prepared, painted on this screen only.
  const [areaPreview, setAreaPreview] = useState<CellRef[] | null>(null);
  const pickSpellPoint = useCallback((next: BoardPlacement | null) => {
    setPlacement(next);
    if (next) boardRef.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  const [gridDims, setGridDims] = useState({ cols: 0, rows: 0 });
  const [addOpen, setAddOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string; forId?: string } | null>(null);
  const tokensRef = useRef(tokens);
  tokensRef.current = tokens;
  const boardRef = useRef<HTMLDivElement>(null);
  const [fogRequest, setFogRequest] = useState(0);
  // Dynamic vision, game master only: look as one player, preview one token, show the light levels.
  const [viewAs, setViewAs] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [showLighting, setShowLighting] = useState(false);
  const [lightsOpen, setLightsOpen] = useState(false);
  const banners = mapBanners({
    isDm,
    tokens: tokens.length,
    fogEnabled: map.fog_enabled,
    revealedCells: map.fog_revealed_cells.length,
  });

  // Side column tabs: the table tools, and the compendium (mounted on first use, then kept so its search stays).
  const bridge = useCompendiumBridge();
  type Tab = 'table' | 'compendium' | 'book' | 'sheet';
  const [tab, setTab] = useState<Tab>('table');
  const [compendiumUsed, setCompendiumUsed] = useState(false);
  const [bookUsed, setBookUsed] = useState(false);
  const [sheetUsed, setSheetUsed] = useState(false);
  const [bookRequest, setBookRequest] = useState<BookOpenRequest | null>(null);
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

  function showTab(next: Tab) {
    setTab(next);
    if (next === 'compendium') setCompendiumUsed(true);
    if (next === 'book') setBookUsed(true);
    if (next === 'sheet') setSheetUsed(true);
  }

  function openInBook(sectionKey: string) {
    setBookRequest((prev) => ({ sectionKey, n: (prev?.n ?? 0) + 1 }));
    showTab('book');
    sideRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  function addToEncounter(slug: string) {
    setTab('table');
    setReinforceMode(false);
    setBuilderOpen(true);
    setAddRequest((prev) => ({ slug, n: (prev?.n ?? 0) + 1 }));
  }

  const encounter = useEncounter({ supabase, mapId: map.id, campaignId, userId, isDm, tokens });
  // The Table log shows the GM's attack controls from this same state (only the GM, only in a fight).
  usePublishEncounter(encounter, isDm && encounter.encounter !== null);
  useEffect(() => {
    if (!pendingReinforcements) return;
    const present = new Set(encounter.combatants.map((c) => c.id));
    if (!pendingReinforcements.every((id) => present.has(id))) return;
    const ids = pendingReinforcements;
    setPendingReinforcements(null);
    void encounter.rollReinforcements(ids).then((r) => {
      setMessage({
        tone: r.rolled > 0 ? 'success' : 'error',
        text: reinforcementDoneText(ids.length, r.rolled),
      });
    });
  }, [pendingReinforcements, encounter]);
  const lights = useMapLights({ supabase, mapId: map.id, isDm });
  const walls = useMapWalls({ supabase, mapId: map.id });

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
      // Players read only the lights that reach revealed cells, so the fog changing changes the lights.
      if (!isDm) {
        encounter.reload();
        lights.reload();
      }
    },
    onEncounterEvent: encounter.handleRealtime,
    onLightEvent: lights.handleRealtime,
    onReconnect: () => {
      encounter.reload();
      lights.reload();
    },
  });

  const insertToken = async (draft: NewTokenDraft, col: number, row: number) => {
    setPlacement(null);
    const { data, error } = await supabase
      .from('tokens')
      .insert({ ...draft, map_id: map.id, campaign_id: campaignId, created_by: userId, grid_col: col, grid_row: row })
      .select('*')
      .single();
    if (error || !data) {
      if (draft.image_path) void supabase.storage.from('tokens').remove([draft.image_path]);
      setMessage({ tone: 'error', text: TOKEN_ERRORS.add });
      return;
    }
    const created = data as unknown as TokenRow;
    setTokens((prev) => (prev.some((t) => t.id === created.id) ? prev : [...prev, created]));
    setSelectedId(created.id);
    setMessage({ tone: 'success', text: `${created.label} added`, forId: created.id });
    notifyTokensChanged();
  };

  // "Add to map": the next click on a cell places the token. Esc puts it on the free cell nearest the middle.
  const placeDraft = (draft: NewTokenDraft) => {
    setAddOpen(false);
    setMessage(null);
    const size = tokenCellsForSize(draft.creature_size);
    setPlacement({
      message: `Click a cell to place ${draft.label}. Esc to cancel.`,
      onCell: (col, row) => void insertToken(draft, col, row),
      onCancel: () => {
        const free = findFreeCell(
          gridDims,
          tokensRef.current.map((t) => ({ col: t.grid_col, row: t.grid_row, size: t.size_cells })),
          size,
        );
        void insertToken(draft, free.col, free.row);
      },
    });
    boardRef.current?.scrollIntoView({ block: 'start' });
  };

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

  const dynamic = map.vision_mode === 'dynamic';
  const previewToken = previewId ? (tokens.find((t) => t.id === previewId) ?? null) : null;
  useEffect(() => {
    // Back to manual, or the previewed token is gone: leave the DM-only views.
    if (!dynamic) {
      setViewAs(null);
      setPreviewId(null);
      setShowLighting(false);
      setLightsOpen(false);
    } else if (previewId && !previewToken) setPreviewId(null);
  }, [dynamic, previewId, previewToken]);

  // The Book is for the game master only, and looking "as a player" must look like a player's screen:
  // no tab, and the panel is unmounted (a player's page never asks for it).
  const showBook = isDm && !!book && book.books.length > 0 && viewAs === null;
  useEffect(() => {
    if (!showBook && tab === 'book') setTab('table');
  }, [showBook, tab]);

  // The Sheet tab: the player's own sheets (or, for the game master, their own and the ones of the player
  // they look as). "View as" shows the emulated player's tab.
  const sheetViewerId = sheetViewer({ isDm, userId, viewAs });
  const mySheets = useMemo(() => sheetCharactersFor(sheetCharacters, sheetViewerId), [sheetCharacters, sheetViewerId]);
  const showSheet = showSheetTab({ isDm, mineCount: mySheets.length, viewAs });
  useEffect(() => {
    if (!showSheet && tab === 'sheet') setTab('table');
  }, [showSheet, tab]);
  useEffect(() => {
    if (!showSheet) return;
    function onKey(e: KeyboardEvent) {
      if (!isSheetShortcut(e)) return;
      e.preventDefault();
      setTab((cur) => (cur === 'sheet' ? 'table' : 'sheet'));
      setSheetUsed(true);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showSheet]);

  const names = useMemo(() => {
    const out: Record<string, string> = {};
    for (const p of dmTools?.players ?? []) out[p.user_id] = p.display_name;
    return out;
  }, [dmTools?.players]);

  // Tokens whose combatant in the active fight is Blinded see only their own cell (and Blindsight).
  const blindedIds = useMemo(() => {
    const out = new Set<string>();
    for (const c of encounter.combatants) if (c.conditions.includes('blinded')) out.add(c.tokenId);
    return out;
  }, [encounter.combatants]);

  const vision = useMemo(() => {
    if (!dynamic) return null;
    const { cols, rows } = gridDims;
    if (cols <= 0 || rows <= 0) return null;
    const grid = (sources: ReturnType<typeof lightSourcesFrom>, sub = 1) =>
      computeLightGrid({ cols, rows, sub, ambient: map.ambient_light, sources, blocks });
    const sight = sightTestsFor(walls.walls);
    // Light stops at walls and closed doors (and windows, for now), like sight.
    const blocks = lightBlocksFor(walls.walls);
    // The rules run on the map grid; the painter samples SUB times finer so the edges are circles.
    const fineOf = (sources: ReturnType<typeof lightSourcesFrom>, observers: ReturnType<typeof observersFor>) => ({
      sub: PAINT_SUB,
      perception: computePerceptionFine({ cols, rows, sub: PAINT_SUB, ambient: map.ambient_light, sources, observers, sight, blocks }),
    });
    if (isDm && previewToken) {
      // The preview is the creature's own view in the world: every token and every light counts.
      const sources = lightSourcesFrom(tokens, lights.lights);
      const observers = [observerOf(previewToken, blindedIds.has(previewToken.id))];
      const v = computeVision({ grid: grid(sources), observers, targets: targetsFrom(tokens), sight });
      return {
        paint: paintPreview({ vision: v, fine: fineOf(sources, observers), look: viewLookOf([previewToken], lights.lights) }),
        tokenModes: previewTokenView({ tokens, observerId: previewToken.id, vision: v }),
        asPlayer: false,
      };
    }
    if (isDm && !viewAs) {
      const g = showLighting ? grid(lightSourcesFrom(tokens, lights.lights), PAINT_SUB) : null;
      return {
        paint: paintDm({ cols, rows, fogEnabled: map.fog_enabled, revealed: map.fog_revealed_cells, lighting: g, lightBlur: lightBlurFactor(lights.lights.map((l) => l.light_sharpness)) }),
        tokenModes: null,
        asPlayer: false,
      };
    }
    // A player, or the game master looking as one: only what that player's browser would receive.
    const viewer = isDm ? (viewAs as string) : userId;
    const rowsOf = tokensVisibleAsPlayer(map, tokens, viewer);
    const lightsOf = isDm ? lightsVisibleAsPlayer(map, lights.lights) : lights.lights;
    const sources = lightSourcesFrom(rowsOf, lightsOf, { forPlayer: true, viewerUserId: viewer });
    const observers = observersFor(rowsOf, viewer, blindedIds);
    const v = computeVision({ grid: grid(sources), observers, targets: targetsFrom(rowsOf), sight });
    return {
      paint: paintPlayer({
        cols,
        rows,
        fogEnabled: map.fog_enabled,
        revealed: map.fog_revealed_cells,
        vision: v,
        fine: fineOf(sources, observers),
        look: viewLookOf(rowsOf.filter((t) => t.owner_user_id === viewer), lightsOf),
      }),
      tokenModes: playerTokenView({ map, tokens, viewerUserId: viewer, vision: v, cols, rows }),
      asPlayer: isDm,
    };
  }, [dynamic, gridDims, map, tokens, lights.lights, walls.walls, blindedIds, isDm, userId, viewAs, previewToken, showLighting]);

  const dmOwnView = isDm && dynamic && !viewAs && !previewId;
  const lightMarkers = dmOwnView ? lights.lights.map((l) => ({ ...l, label: lights.labels[l.id] ?? '' })) : null;
  // Notes, pins and token notes of an installed adventure: hidden while the game master looks as a player.
  const scene = isDm && !viewAs && !previewId ? (book?.scene ?? null) : null;
  const { open: pinsOnMap, setOpen: setPinsOnMap } = useCollapsed('scene-pins-on-map', true);
  const pinMarkers = scene && pinsOnMap ? scene.gm.pins : null;
  const openNoteLink = (l: { kind: string | null; slug: string | null }) => {
    if (!l.kind || !l.slug) return;
    if (l.kind === 'section') {
      if (showBook) openInBook(l.slug);
    } else if (l.kind !== 'scene' && l.kind !== 'encounter') bridge?.open(l.kind, l.slug);
  };
  const lightsPanelOpen = lightsOpen && dmOwnView;
  const wallsTool = useWallsTool({ walls, enabled: dmOwnView });
  const overlaysTool = useOverlaysTool({
    supabase,
    mapId: map.id,
    campaignId,
    isDm,
    showHidden: isDm && !viewAs && !previewId,
    cols: gridDims.cols,
    rows: gridDims.rows,
    setPlacement,
  });
  const openVisionSettings = () => {
    setTab('table');
    setSettingsOpen(true);
    requestAnimationFrame(() => document.getElementById('map-settings-panel')?.scrollIntoView({ block: 'nearest' }));
  };

  // Movement with game master approval: the Board prop, the GM's bar and the status line over the map.
  const move = useMoveApproval({
    supabase,
    map,
    setMap,
    tokens,
    setTokens,
    isDm,
    userId,
    gridDims,
    walls: walls.walls,
    playerPaint: !isDm && vision ? vision.paint : null,
    draggingIdRef,
    notifyTokensChanged,
  });

  const viewAsList = useMemo(() => viewAsOptions(tokens, names), [tokens, names]);
  const visionTools =
    isDm && dynamic
      ? {
          viewAs: {
            options: viewAsList,
            value: viewAs,
            onChange: (id: string | null) => {
              setViewAs(id);
              if (id) setPreviewId(null);
            },
          },
          preview: {
            active: previewId !== null,
            selectedLabel: tokens.find((t) => t.id === selectedId)?.label ?? null,
            onToggle: () => {
              if (previewId) setPreviewId(null);
              else if (selectedId) {
                setPreviewId(selectedId);
                setViewAs(null);
              }
            },
          },
          showLighting: { value: showLighting, onChange: setShowLighting },
          summary: visionSummary(tokens),
          lights: { open: lightsOpen, onToggle: () => setLightsOpen((o) => !o) },
        }
      : null;
  const visionHint =
    isDm && dynamic
      ? {
          tool: previewId ? ('preview' as const) : null,
          previewLabel: previewToken?.label ?? null,
          viewAsName: viewAs ? (viewAsList.find((o) => o.userId === viewAs)?.label ?? null) : null,
          active: previewId !== null || viewAs !== null,
        }
      : null;

  const selectedToken = tokens.find((t) => t.id === selectedId) ?? null;
  const selectedCombatant = encounter.combatants.find((c) => c.tokenId === selectedId) ?? null;
  const selectedMonster = selectedCombatant?.monsterSlug ? (encounter.monsters[selectedCombatant.monsterSlug] ?? null) : null;
  const hiddenMonsterIds = isDm ? hiddenMonsterTokenIds(encounter.combatants, tokens) : [];

  // Makes every hidden monster of the fight visible, with the same write the token panel uses.
  async function revealAllMonsters(): Promise<{ revealed: number; failed: number }> {
    const ids = hiddenMonsterTokenIds(encounter.combatants, tokensRef.current);
    setTokens((prev) => prev.map((t) => (ids.includes(t.id) ? { ...t, visible_to_players: true } : t)));
    const results = await Promise.all(ids.map((id) => setTokenVisibility(supabase, id, true)));
    const failedIds = ids.filter((_, i) => results[i].error);
    if (failedIds.length > 0) {
      setTokens((prev) => prev.map((t) => (failedIds.includes(t.id) ? { ...t, visible_to_players: false } : t)));
    }
    if (failedIds.length < ids.length) notifyTokensChanged();
    return { revealed: ids.length - failedIds.length, failed: failedIds.length };
  }
  // Vision sits right after the token panel, or after the combatant panel that replaces it in combat.
  const inCombatPanel = isDm && !!selectedCombatant && !!encounter.encounter;
  const visionPanel =
    selectedToken && (isDm || selectedToken.owner_user_id === userId) ? (
      <TokenVisionPanel
        supabase={supabase}
        token={selectedToken}
        isDm={isDm}
        userId={userId}
        characterOptions={dmTools?.characterOptions ?? []}
        setTokens={setTokens}
      />
    ) : null;
  const hasTracker = isDm || encounter.encounter !== null;
  // Round 0 is still setting up; from round 1 the fight is on and the preparation panels fold.
  const combatStarted = (encounter.encounter?.round ?? 0) > 0;

  // The compendium tab is for everyone, so the side column is always there.
  const hasSide = true;
  const tabs: readonly (readonly [Tab, string])[] = [
    ['table', 'Table'],
    ...(showSheet ? ([['sheet', 'Sheet']] as const) : []),
    ['compendium', 'Compendium'],
    ...(showBook ? ([['book', 'Book']] as const) : []),
  ];

  if (gone) {
    return (
      <div className="mx-auto w-full max-w-measure py-10" data-testid="map-gone">
        <Notice tone="info">
          The game master is not showing this scene right now. Ask them to show it again, or go back to the campaign.
        </Notice>
        <Link href={`/campaigns/${campaignId}`} className={`${buttonClasses('secondary')} mt-4`}>
          Back to the campaign
        </Link>
      </div>
    );
  }

  // lg+: the board takes every pixel left of a fixed-width side column (17rem at lg, 20rem at xl, so a 1024 px tablet keeps the map above 60% of the width) and the
  // full height left by the page header. Below lg: board first (a fixed share
  // of the window height), side content stacked under it.
  return (
    <SpellWallsProvider walls={walls.walls} isDm={isDm} setPlacement={pickSpellPoint} setAreaPreview={setAreaPreview}>
    <div
      className={`grid min-h-0 min-w-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-3 lg:grid-rows-[minmax(0,1fr)] ${
        hasSide
          ? sideColumnClasses(tab === 'sheet' && showSheet ? 'sheet' : tab === 'book' && showBook ? 'book' : 'none')
          : ''
      }`}
    >
      <div className="flex min-w-0 flex-col gap-2 lg:min-h-0">
        {isDm && <MapControlBar map={map} setMap={setMap} supabase={supabase} moves={move.bar} />}
        {isDm && (
          <MapBanners
            mapId={map.id}
            tokens={tokens.length}
            fogEnabled={map.fog_enabled}
            revealedCells={map.fog_revealed_cells.length}
            onAddTokens={() => {
              setTab('table');
              setAddOpen(true);
              requestAnimationFrame(() => {
                const el = sideRef.current?.querySelector<HTMLElement>('#token-add-panel');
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
        <div ref={boardRef} className="relative min-w-0 flex-1 lg:min-h-0">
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
          placement={placement}
          areaPreview={areaPreview}
          onGridDims={setGridDims}
          fogRequest={fogRequest}
          vision={vision}
          visionTools={visionTools}
          visionHint={visionHint}
          moveApproval={move.board}
          lightMarkers={lightMarkers}
          pinMarkers={pinMarkers}
          overlay={wallsTool.layer}
          layers={overlaysTool}
          onOpenVisionSettings={openVisionSettings}
          onVisionStop={() => {
            setViewAs(null);
            setPreviewId(null);
          }}
        />
        {!isDm && placement?.message && (
          <p role="status" className="pointer-events-none absolute inset-x-2 bottom-2 z-30 mx-auto w-fit rounded-md border border-teal bg-ink px-3 py-2 text-aux text-teal">
            {placement.message}
          </p>
        )}
        {banners.playerBlank && <PlayerBlankNotice />}
        {move.status}
        </div>
      </div>
      {hasSide && (
        <div ref={sideRef} className="min-h-0 min-w-0 space-y-3 lg:overflow-y-auto lg:pr-1">
          <div role="tablist" aria-label="Side panel" className="flex gap-1 panel-bar p-1">
            {tabs.map(([key, label]) => (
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
                  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                    const i = tabs.findIndex(([k]) => k === key);
                    const step = e.key === 'ArrowRight' ? 1 : -1;
                    const target = tabs[(i + step + tabs.length) % tabs.length][0];
                    showTab(target);
                    document.getElementById(`side-tab-${target}`)?.focus();
                  }
                }}
                title={key === 'sheet' ? `Your character sheet (${SHEET_SHORTCUT_LABEL})` : undefined}
                aria-keyshortcuts={key === 'sheet' ? 'Alt+S' : undefined}
                className={`min-h-11 flex-1 rounded px-3 text-aux font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal ${
                  tab === key ? 'bg-slate-hover text-bone ring-1 ring-inset ring-line-strong' : 'text-mist hover:bg-slate-hover hover:text-bone'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div role="tabpanel" id="side-panel-table" aria-labelledby="side-tab-table" hidden={tab !== 'table'} className="space-y-3">
            {dmTools && (
              <div className="space-y-3">
                <Button
                  aria-expanded={addOpen}
                  aria-controls="token-add-panel"
                  onClick={() => {
                    setAddOpen((o) => !o);
                    setMessage(null);
                  }}
                  className="w-full"
                >
                  {addOpen ? 'Close' : 'Add token'}
                </Button>
                {addOpen && (
                  <div id="token-add-panel">
                    <TokenCreateForm
                      campaignId={campaignId}
                      isAdmin={dmTools.isAdmin}
                      players={dmTools.players}
                      monsterOptions={dmTools.monsterOptions}
                      characterOptions={dmTools.characterOptions}
                      onSubmit={placeDraft}
                    />
                  </div>
                )}
              </div>
            )}
            {lightsPanelOpen && (
              <LightsPanel
                lights={lights}
                setPlacement={setPlacement}
                onClose={() => setLightsOpen(false)}
                onChanged={notifyTokensChanged}
              />
            )}
            {wallsTool.panel}
            {overlaysTool.panel}
            {scene && (
              <SceneNotesPanel gm={scene.gm} onOpenInBook={showBook ? openInBook : null} pinsOnMap={pinsOnMap} onPinsOnMap={setPinsOnMap} />
            )}
            {selectedToken && scene?.tokenNotes[selectedToken.id] && (
              <section className="space-y-1 panel p-4" aria-labelledby="token-note-heading" data-testid="token-gm-note">
                <h3 id="token-note-heading" className="text-aux font-semibold text-ember">
                  Note on {selectedToken.label} (game master only)
                </h3>
                <CompendiumMarkdown source={scene.tokenNotes[selectedToken.id]} onLink={openNoteLink} bookLinks />
              </section>
            )}
            {message && (!message.forId || message.forId === selectedId) && <Notice tone={message.tone}>{message.text}</Notice>}
            {selectedToken && !(isDm && selectedCombatant && encounter.encounter) && (
              <TokenPanel
                token={selectedToken}
                isDm={isDm}
                players={dmTools?.players ?? []}
                supabase={supabase}
                setTokens={setTokens}
                onDeleted={() => setSelectedId(null)}
                onTokenChanged={notifyTokensChanged}
              />
            )}
            {!inCombatPanel && visionPanel}
            {hasTracker && (
              <InitiativeTracker
                encounter={encounter}
                isDm={isDm}
                selectedTokenId={selectedId}
                onSelectToken={setSelectedId}
                onBuild={() => {
                  setReinforceMode(false);
                  setBuilderOpen(true);
                }}
                onReinforce={
                  isDm && encounter.encounter
                    ? () => {
                        setReinforceMode(true);
                        setBuilderOpen(true);
                      }
                    : undefined
                }
                hiddenMonsters={hiddenMonsterIds.length}
                installedMap={map.image_bucket === 'adventure-assets'}
                campaignId={campaignId}
                onRevealAll={revealAllMonsters}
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
                reinforcement={reinforceMode}
                onCreated={(ids) => {
                  encounter.reload();
                  if (reinforceMode && ids.length > 0) setPendingReinforcements(ids);
                }}
                addRequest={addRequest}
                isAdmin={dmTools?.isAdmin ?? false}
                characterLevels={characterLevels}
              />
            )}
            {isDm && (
              <PreparedDraftsPanel
                foldedByDefault={combatStarted}
                supabase={supabase}
                campaignId={campaignId}
                characterLevels={characterLevels}
                isAdmin={dmTools?.isAdmin ?? false}
                duplicateRequest={duplicateRequest}
                renderStart={(draft) => (
                  <PreparedStartButton
                    supabase={supabase}
                    draft={draft}
                    currentMapId={map.id}
                    onStarted={(startedMapId) => {
                      if (startedMapId !== map.id) return;
                      encounter.reload();
                      setTab('table');
                    }}
                  />
                )}
              />
            )}
            {isDm && (
              <PreparedEncountersPanel
                foldedByDefault={combatStarted}
                supabase={supabase}
                campaignId={campaignId}
                currentMapId={map.id}
                onDuplicate={(adventureEncounterId) => setDuplicateRequest((prev) => ({ adventureEncounterId, n: (prev?.n ?? 0) + 1 }))}
                onStarted={(startedMapId) => {
                  if (startedMapId !== map.id) return;
                  encounter.reload();
                  setTab('table');
                }}
              />
            )}
            {isDm && selectedCombatant && encounter.encounter && (
              <CombatantPanel
                key={selectedCombatant.id}
                encounter={encounter}
                combatant={selectedCombatant}
                monster={selectedMonster}
                campaignId={campaignId}
              />
            )}
            {inCombatPanel && visionPanel}
            {dmTools && (
              <details
                id="map-settings-panel"
                open={settingsOpen}
                onToggle={(e) => setSettingsOpen(e.currentTarget.open)}
                className="panel-bar"
              >
                <summary className="flex min-h-11 cursor-pointer items-center px-3 text-aux font-semibold hover:bg-slate-hover">
                  Map settings
                </summary>
                <div className="p-2">
                  <MapSettingsForm
                    map={map}
                    onFogChange={(enabled) => setMap((m) => ({ ...m, fog_enabled: enabled }))}
                    onMapChange={(patch) => setMap((m) => ({ ...m, ...patch }))}
                  />
                </div>
              </details>
            )}
          </div>

          <div role="tabpanel" id="side-panel-compendium" aria-labelledby="side-tab-compendium" hidden={tab !== 'compendium'}>
            {compendiumUsed && <CompendiumPanel openRequest={request} isDm={isDm} onAddToEncounter={addToEncounter} />}
          </div>

          {showSheet && (
            <div role="tabpanel" id="side-panel-sheet" aria-labelledby="side-tab-sheet" hidden={tab !== 'sheet'}>
              {sheetUsed && (
                <PlayerSheetPanel
                  key={sheetViewerId}
                  campaignId={campaignId}
                  userId={userId}
                  mine={mySheets}
                  asPlayerName={isDm && viewAs ? (names[viewAs] ?? 'This player') : null}
                />
              )}
            </div>
          )}

          {showBook && book && (
            <div role="tabpanel" id="side-panel-book" aria-labelledby="side-tab-book" hidden={tab !== 'book'}>
              {bookUsed && <BookPanel campaignId={campaignId} data={book} openRequest={bookRequest} active={tab === 'book'} />}
            </div>
          )}
        </div>
      )}
    </div>
    </SpellWallsProvider>
  );
}
