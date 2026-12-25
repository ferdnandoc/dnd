'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type MutableRefObject, type ReactNode, type SetStateAction } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { MapRow, TokenRow } from '@/lib/types';
import { colorForUser } from '@/lib/boardLive';
import { useBoardLive } from '@/lib/useBoardLive';
import { isVideoPath } from '@/lib/mapMedia';
import { tokenArtUrl } from '@/lib/monsterTokens';
import { formatDistance, rulerDistance, snapPoint, templateCells, type CellRef, type Pt, type TemplateShape } from '@/lib/measure';
import { gridDimsFor } from '@/lib/gridDims';
import { shouldPersistTokenMove, type DragOrigin } from '@/lib/tokenDrag';
import {
  MAX_SCALE,
  MIN_SCALE,
  boardPointFromClient,
  clampPan,
  fitView,
  panBy,
  pinchView,
  wheelScaleFactor,
  zoomAt,
  type View,
} from '@/lib/boardView';
import {
  hideAll,
  hideRect,
  rectCellCount,
  rectFromCells,
  revealAll,
  revealRect,
  sameCells,
  type CellRect,
  type FogCell,
  cellsInCircle,
  revealCells,
  hideCells,
} from '@/lib/fogArea';
import { levelsFromFog } from '@/lib/visionRender';
import { stepRotation } from '@/lib/rotation';
import { popFogHistory, pushFogHistory } from '@/lib/fogHistory';
import { saveFogEnabled } from '@/lib/fogActions';
import { toolHint, type FogMode, type FogTool } from '@/lib/mapToolbar';
import { BoardToolbar } from './BoardToolbar';
import { TokenView, type TokenCombatOverlay } from './TokenView';
import { VisionLayer } from './VisionLayer';
import { paintManual, type VisionPaint } from '@/lib/visionPaint';
import type { TokenMode } from '@/lib/visionInputs';
import { formatSenses, parseSenses } from '@/lib/senses';
import type { VisionTool } from '@/lib/mapToolbar';
import type { VisionToolbarProps } from './BoardToolbar';
import type { BoardMoveApproval } from './useMoveApproval';
import { useBoardEditing } from './useBoardEditing';
import { useDrawTool } from './useDrawTool';
import { useFogPolygon } from './useFogPolygon';

export type BoardPlacement = {
  onCell: (col: number, row: number) => void;
  onCancel: () => void;
  message?: string;
  /** Cells to paint under the pointer while the cell is being chosen. */
  footprint?: (col: number, row: number) => CellRef[];
};

type CellPos = { col: number; row: number };

type Point = { x: number; y: number };

function cellKey(col: number, row: number) {
  return `${col},${row}`;
}

/** Wraps a raw pixel offset into [0, cellSize) - the phase at which grid lines repeat. */
function phaseOf(offset: number, cellSize: number) {
  return ((offset % cellSize) + cellSize) % cellSize;
}

export function Board({
  map,
  setMap,
  tokens,
  setTokens,
  isLive,
  onTokenMoved,
  draggingIdRef,
  selectedId,
  onSelect,
  isDm,
  userId,
  mapImageUrl,
  tokenImageUrls,
  combatOverlay,
  placement,
  areaPreview = null,
  onGridDims,
  fogRequest = 0,
  vision = null,
  visionTools = null,
  visionHint = null,
  onVisionStop,
  moveApproval = null,
  lightMarkers = null,
  pinMarkers = null,
  onOpenVisionSettings = null,
  overlay = null,
  layers = null,
}: {
  map: MapRow;
  setMap: Dispatch<SetStateAction<MapRow>>;
  tokens: TokenRow[];
  setTokens: Dispatch<SetStateAction<TokenRow[]>>;
  isLive: boolean;
  /** Called after a token move is saved, so players reload what they can see. */
  onTokenMoved?: () => void;
  draggingIdRef: MutableRefObject<string | null>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  isDm: boolean;
  userId: string;
  mapImageUrl: string;
  tokenImageUrls: Record<string, string>;
  combatOverlay?: Record<string, TokenCombatOverlay>;
  /** While set, a tap on the board (not a pan) calls onCell and no other mode reacts. */
  placement?: BoardPlacement | null;
  /** Cells of the area spell being prepared by this user (nothing is saved or sent). */
  areaPreview?: CellRef[] | null;
  onGridDims?: (dims: { cols: number; rows: number }) => void;
  /** Increments when the page asks the board to start painting reveal (the tips strip). */
  fogRequest?: number;
  /** Dynamic vision: the masks, and how each token is drawn (null modes: the DM sees every token). */
  vision?: { paint: VisionPaint; tokenModes: Record<string, TokenMode> | null; asPlayer: boolean } | null;
  visionTools?: VisionToolbarProps | null;
  /** Preview or "View as" in progress; they share the Esc ladder with the fog tools. */
  visionHint?: { tool: VisionTool; previewLabel: string | null; viewAsName: string | null; active: boolean } | null;
  onVisionStop?: () => void;
  /** Movement with GM approval: a drag of the player's own token becomes a request (null: always move directly). */
  moveApproval?: BoardMoveApproval | null;
  /** Game master only, own view only: where the map lights are, as small icons. */
  lightMarkers?: { id: string; col: number; row: number; kind: 'light' | 'darkness'; label: string }[] | null;
  /** Game master only, own view only: the numbered pins of an installed scene. */
  pinMarkers?: { key: string; name: string; cell: [number, number] }[] | null;
  /** Manual map: lets the toolbar send the game master to the Vision setting. */
  onOpenVisionSettings?: (() => void) | null;
  /** Game master wall tool: draws inside the board (above the tokens), given the board pixel geometry. */
  overlay?: ((g: { cellSize: number; offsetX: number; offsetY: number; width: number; height: number }) => ReactNode) | null;
  /** Map overlays: effect markers go under the tokens, the foreground over them (pointer-events none, they never take a click). */
  layers?: {
    below: (g: { cellSize: number; offsetX: number; offsetY: number; width: number; height: number }) => ReactNode;
    above: (g: { cellSize: number; offsetX: number; offsetY: number; width: number; height: number }) => ReactNode;
  } | null;
}) {
  const supabase = useMemo(() => createClient(), []);
  const live = useBoardLive({ supabase, mapId: map.id, userId });
  const [notice, setNotice] = useState<string | null>(null);
  const [view, setView] = useState<View>({ scale: 1, tx: 0, ty: 0 });
  const draw = useDrawTool({
    supabase,
    mapId: map.id,
    userId,
    isDm,
    scale: view.scale,
    cellSize: map.grid_cell_size_px,
    offsetX: map.grid_offset_x_px,
    offsetY: map.grid_offset_y_px,
    setNotice,
  });
  const setDrawTool = draw.setTool;
  const [fogMode, setFogMode] = useState<FogMode>(null);
  const [fogTool, setFogTool] = useState<FogTool>('area');
  useEffect(() => {
    if (isDm && fogRequest > 0) {
      setFogMode('reveal');
      setDrawTool(null);
    }
  }, [fogRequest, isDm, setDrawTool]);
  const [areaDrag, setAreaDrag] = useState<{ start: CellPos; current: CellPos } | null>(null);
  const areaDragRef = useRef<{ id: number; start: CellPos; current: CellPos } | null>(null);
  // Undo history: the revealed list as it was before each of the last fog operations (up to 10).
  const [fogHistory, setFogHistory] = useState<FogCell[][]>([]);
  const [fogSaving, setFogSaving] = useState(false);
  const strokeBaseRef = useRef<FogCell[] | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [calibrating, setCalibrating] = useState(false);
  // Ruler and area templates: a purely local overlay, nothing is saved.
  const [measureMode, setMeasureMode] = useState<'ruler' | 'ping' | TemplateShape | null>(null);
  const [measureSize, setMeasureSize] = useState(4);
  const measuringRef = useRef(false);
  const [measureDrag, setMeasureDrag] = useState<{ start: Point; current: Point } | null>(null);
  const [calibrationDrag, setCalibrationDrag] = useState<{ start: Point; current: Point } | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);

  const viewportRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef(view);
  // True once the user zooms or pans by hand: a resize then only re-clamps instead of re-fitting.
  const userAdjustedRef = useRef(false);
  viewRef.current = view;
  // Active pointers on the viewport (viewport coords) and the gesture they form.
  const pointersRef = useRef<Map<number, Point>>(new Map());
  const gestureRef = useRef<
    | { kind: 'pan'; id: number; last: Point }
    | { kind: 'pinch'; ids: [number, number]; startView: View; startA: Point; startB: Point }
    | null
  >(null);

  const boardRef = useRef<HTMLDivElement>(null);
  const paintingRef = useRef(false);
  // Cell the token occupied when the drag started (pointermove rewrites the state as it goes).
  const dragOriginRef = useRef<DragOrigin | null>(null);
  const paintedCellsRef = useRef<Set<string>>(new Set());
  const saveFogTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    draggingIdRef.current = draggingId;
  }, [draggingId]);

  // Load the map image at its native resolution so the grid can be
  // calibrated in real pixels - no CSS scaling to account for.
  useEffect(() => {
    setNaturalSize(null);
    if (isVideoPath(map.image_path)) {
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.src = mapImageUrl;
      v.onloadedmetadata = () => setNaturalSize({ width: v.videoWidth, height: v.videoHeight });
      return;
    }
    const img = new window.Image();
    img.src = mapImageUrl;
    img.onload = () => setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
  }, [mapImageUrl, map.image_path]);

  const cellSize = map.grid_cell_size_px;
  const offsetX = map.grid_offset_x_px;
  const offsetY = map.grid_offset_y_px;
  const boardWidth = naturalSize?.width ?? 0;
  const boardHeight = naturalSize?.height ?? 0;

  // The grid may not start exactly at the image's top-left corner (maps
  // usually have a margin), so cols/rows are derived from the calibrated
  // offset + the image's real size rather than trusted from stale DB values.
  const gridDims = useMemo(() => {
    if (!naturalSize) return { cols: 0, rows: 0 };
    return gridDimsFor(naturalSize.width, naturalSize.height, cellSize, offsetX, offsetY);
  }, [naturalSize, offsetX, offsetY, cellSize]);

  useEffect(() => {
    onGridDims?.(gridDims);
  }, [gridDims, onGridDims]);

  // Placement mode: Escape cancels. The latest callback is read through a ref.
  const placementRef = useRef(placement ?? null);
  placementRef.current = placement ?? null;
  const tapRef = useRef<{ id: number; start: Point; moved: boolean } | null>(null);
  const placing = !!placement;
  const [hoverCell, setHoverCell] = useState<CellPos | null>(null);
  useEffect(() => {
    if (!placing) setHoverCell(null);
  }, [placing]);
  useEffect(() => {
    if (!placing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') placementRef.current?.onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [placing]);

  // Escape, one step at a time: first the drag in progress (rectangle or calibration box),
  // then the active tool. A confirmation in the toolbar handles its own Escape (it calls preventDefault).
  const visionActive = visionHint?.active ?? false;
  const toolActive = calibrating || fogMode !== null || visionActive || measureMode !== null || draw.tool !== null;
  const escapeRef = useRef<() => void>(() => {});
  escapeRef.current = () => {
    if (measureDrag) {
      setMeasureDrag(null);
      return;
    }
    if (areaDragRef.current || calibrationDrag || polygon.drawing || draw.stroking) {
      cancelToolStroke();
      return;
    }
    if (placementRef.current) return;
    stopTool();
  };
  useEffect(() => {
    if (!toolActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) escapeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toolActive]);

  // Token drag: Escape aborts it and puts the token back where it started.
  const tokenDragActive = draggingId !== null;
  const cancelTokenDragRef = useRef<() => void>(() => {});
  cancelTokenDragRef.current = () => cancelTokenDrag();
  useEffect(() => {
    if (!tokenDragActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancelTokenDragRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tokenDragActive]);

  const revealedSet = useMemo(
    () => new Set(map.fog_revealed_cells.map(([c, r]) => cellKey(c, r))),
    [map.fog_revealed_cells],
  );

  // Manual mode paints the fog exactly as before; dynamic vision brings its own masks.
  const fogPaint = useMemo<VisionPaint>(
    () =>
      paintManual({
        cols: gridDims.cols,
        rows: gridDims.rows,
        fogEnabled: map.fog_enabled,
        revealed: map.fog_revealed_cells,
        isDm,
      }),
    [map.fog_enabled, map.fog_revealed_cells, gridDims.cols, gridDims.rows, isDm],
  );
  const paint = vision?.paint ?? fogPaint;

  const clampToGrid = (col: number, row: number) => ({
    col: Math.min(Math.max(col, 0), Math.max(gridDims.cols - 1, 0)),
    row: Math.min(Math.max(row, 0), Math.max(gridDims.rows - 1, 0)),
  });

  // Board pixels from a pointer event. The board element is CSS-transformed
  // (zoom + pan), so its bounding rect already includes both; dividing by the
  // scale undoes the zoom.
  const pointFromEvent = (e: { clientX: number; clientY: number }): Point => {
    const rect = boardRef.current!.getBoundingClientRect();
    return boardPointFromClient({ x: e.clientX, y: e.clientY }, { x: rect.left, y: rect.top }, viewRef.current.scale);
  };

  // --- zoom / pan -----------------------------------------------------------

  const viewportSize = () => {
    const r = viewportRef.current?.getBoundingClientRect();
    return { width: r?.width ?? 0, height: r?.height ?? 0 };
  };

  const applyView = useCallback(
    (next: View) => {
      const clamped = clampPan(next, viewportSize(), { width: boardWidth, height: boardHeight });
      viewRef.current = clamped;
      setView(clamped);
    },
    [boardWidth, boardHeight],
  );

  const viewportPoint = (clientX: number, clientY: number): Point => {
    const r = viewportRef.current!.getBoundingClientRect();
    return { x: clientX - r.left, y: clientY - r.top };
  };

  const zoomBy = (factor: number, anchor?: Point) => {
    const size = viewportSize();
    const at = anchor ?? { x: size.width / 2, y: size.height / 2 };
    userAdjustedRef.current = true;
    applyView(zoomAt(viewRef.current, viewRef.current.scale * factor, at));
  };

  const resetView = useCallback(() => {
    const r = viewportRef.current?.getBoundingClientRect();
    if (!r) return;
    userAdjustedRef.current = false;
    applyView(fitView({ width: r.width, height: r.height }, { width: boardWidth, height: boardHeight }));
  }, [applyView, boardWidth, boardHeight]);

  // Fit the map to the viewport once its size is known.
  useEffect(() => {
    if (naturalSize) resetView();
    // only when a (new) map image has loaded
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [naturalSize]);

  // Keep the map fitted when the window, the chat dock or the side column
  // changes the viewport size; after a manual zoom/pan only re-clamp.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      if (userAdjustedRef.current) applyView(viewRef.current);
      else applyView(fitView({ width: r.width, height: r.height }, { width: boardWidth, height: boardHeight }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [applyView, boardWidth, boardHeight, naturalSize]);

  // Rotation: hold E and turn the wheel over the board to turn the selected token (Alt for 5 degree steps).
  const eHeldRef = useRef(false);
  const rotateRef = useRef<(deltaY: number, fine: boolean) => boolean>(() => false);
  const rotateSaveRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));
    const down = (e: KeyboardEvent) => {
      if ((e.key === 'e' || e.key === 'E') && !typing(e.target)) eHeldRef.current = true;
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'e' || e.key === 'E') eHeldRef.current = false;
    };
    const blur = () => {
      eHeldRef.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  // Wheel zoom needs a non-passive listener to be able to preventDefault.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (eHeldRef.current && rotateRef.current(e.deltaY, e.altKey)) return;
      const r = el.getBoundingClientRect();
      const factor = wheelScaleFactor(e.deltaY, e.deltaMode);
      const anchor = { x: e.clientX - r.left, y: e.clientY - r.top };
      userAdjustedRef.current = true;
      applyView(zoomAt(viewRef.current, viewRef.current.scale * factor, anchor));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [applyView, naturalSize]);

  const cancelToolStroke = (keepPolygon = false) => {
    if (keepPolygon) polygon.abortPress();
    else polygon.cancel();
    draw.cancelStroke();
    paintingRef.current = false;
    areaDragRef.current = null;
    setAreaDrag(null);
    setCalibrationDrag(null);
  };

  // Gesture bookkeeping runs in the capture phase so a second finger is known
  // to be a pinch before the board or a token reacts to it.
  const onViewportPointerDownCapture = (e: React.PointerEvent) => {
    const p = viewportPoint(e.clientX, e.clientY);
    pointersRef.current.set(e.pointerId, p);
    // While a cell is being picked (place a token, a light), a token under the pointer is just a cell.
    const onControl = (e.target as HTMLElement).closest(placementRef.current ? '[data-no-pan]:not([data-token])' : '[data-no-pan]');
    if (pointersRef.current.size === 2 && !draggingIdRef.current) {
      const [a, b] = Array.from(pointersRef.current.entries());
      gestureRef.current = { kind: 'pinch', ids: [a[0], b[0]], startView: viewRef.current, startA: a[1], startB: b[1] };
      cancelToolStroke(true);
      return;
    }
    if (pointersRef.current.size > 2) return;
    const middleButton = e.pointerType === 'mouse' && e.button === 1;
    if (placementRef.current && !onControl && pointersRef.current.size === 1 && e.button === 0) {
      tapRef.current = { id: e.pointerId, start: p, moved: false };
    }
    const toolActive = (calibrating || !!fogMode || measureMode !== null || draw.tool !== null) && !placementRef.current;
    // Shift + drag on empty board with no tool active: selection rectangle (a plain drag still pans).
    if (!onControl && !toolActive && !placementRef.current && !visionActive && sel.beginMarquee(e, true)) return;
    if (!onControl && (middleButton || !toolActive) && (e.button === 0 || middleButton)) {
      if (middleButton) e.preventDefault();
      gestureRef.current = { kind: 'pan', id: e.pointerId, last: p };
      viewportRef.current?.setPointerCapture(e.pointerId);
      // The viewport owns this pointer now (the board never sees its moves),
      // so a tap on the background clears the token selection here. A cell being picked keeps it:
      // the panel of the selected monster is the one that asked for the point.
      if (!placementRef.current) onSelect(null);
    }
  };

  const onViewportPointerMoveCapture = (e: React.PointerEvent) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    const p = viewportPoint(e.clientX, e.clientY);
    pointersRef.current.set(e.pointerId, p);
    const tap = tapRef.current;
    if (tap && tap.id === e.pointerId && Math.hypot(p.x - tap.start.x, p.y - tap.start.y) > 8) tap.moved = true;
    const g = gestureRef.current;
    if (g?.kind === 'pinch') {
      const a = pointersRef.current.get(g.ids[0]);
      const b = pointersRef.current.get(g.ids[1]);
      userAdjustedRef.current = true;
      if (a && b) applyView(pinchView(g.startView, g.startA, g.startB, a, b));
    } else if (g?.kind === 'pan' && g.id === e.pointerId) {
      userAdjustedRef.current = true;
      applyView(panBy(viewRef.current, p.x - g.last.x, p.y - g.last.y));
      g.last = p;
    }
  };

  const onViewportPointerEndCapture = (e: React.PointerEvent) => {
    const tap = tapRef.current;
    if (tap && tap.id === e.pointerId) {
      tapRef.current = null;
      if (e.type === 'pointerup' && !tap.moved && pointersRef.current.size === 1 && placementRef.current) {
        const c = cellFromPoint(pointFromEvent(e));
        const { col, row } = clampToGrid(c.col, c.row);
        if (gridDims.cols > 0 && gridDims.rows > 0) placementRef.current.onCell(col, row);
      }
    }
    if (pointersRef.current.size > 1) tapRef.current = null;
    pointersRef.current.delete(e.pointerId);
    const g = gestureRef.current;
    if (g?.kind === 'pinch') {
      if (pointersRef.current.size < 2) gestureRef.current = null;
    } else if (g?.kind === 'pan' && g.id === e.pointerId) {
      gestureRef.current = null;
    }
    if (pointersRef.current.size === 0) gestureRef.current = null;
  };

  const pinching = () => gestureRef.current?.kind === 'pinch';

  const cellFromPoint = ({ x, y }: Point) => ({
    col: Math.floor((x - offsetX) / cellSize),
    row: Math.floor((y - offsetY) / cellSize),
  });

  const pixelOfCell = (col: number, row: number) => ({
    x: offsetX + col * cellSize,
    y: offsetY + row * cellSize,
  });

  // --- fog painting -----------------------------------------------------

  const persistFog = useCallback(
    (cells: [number, number][]) => {
      if (saveFogTimeout.current) clearTimeout(saveFogTimeout.current);
      saveFogTimeout.current = setTimeout(async () => {
        // The query builder is lazy: it only sends the request once awaited.
        const { error } = await supabase.from('maps').update({ fog_revealed_cells: cells }).eq('id', map.id);
        if (error) setNotice('Could not save the fog.');
      }, 600);
    },
    [map.id, supabase],
  );

  // Saves the whole list in ONE update (area edits, reveal/hide all, undo).
  const persistFogNow = async (cells: FogCell[]) => {
    if (saveFogTimeout.current) clearTimeout(saveFogTimeout.current);
    saveFogTimeout.current = null;
    const { error } = await supabase.from('maps').update({ fog_revealed_cells: cells }).eq('id', map.id);
    if (error) setNotice('Could not save the fog.');
  };

  const commitFog = (next: FogCell[]) => {
    if (sameCells(map.fog_revealed_cells, next)) return;
    setNotice(null);
    setFogHistory((h) => pushFogHistory(h, map.fog_revealed_cells as FogCell[]));
    setMap((prev) => ({ ...prev, fog_revealed_cells: next }));
    void persistFogNow(next);
  };

  const polygon = useFogPolygon({
    mode: isDm && fogTool === 'polygon' ? fogMode : null,
    cols: gridDims.cols,
    rows: gridDims.rows,
    cellSize,
    offsetX,
    offsetY,
    width: boardWidth,
    height: boardHeight,
    scale: view.scale,
    onClose: (cells) => {
      if (cells.length === 0) {
        setNotice('That area is too small: it does not cover the center of any square.');
        return;
      }
      commitFog(fogMode === 'reveal' ? revealCells(map.fog_revealed_cells, cells) : hideCells(map.fog_revealed_cells, cells));
    },
  });

  const undoFog = () => {
    const popped = popFogHistory(fogHistory);
    if (!popped) return;
    setFogHistory(popped.rest);
    setNotice(null);
    setMap((m) => ({ ...m, fog_revealed_cells: popped.snapshot }));
    void persistFogNow(popped.snapshot);
  };

  // The fog switch in the toolbar writes the same column as Map settings (saveFogEnabled).
  const toggleFog = async () => {
    const next = !map.fog_enabled;
    setFogSaving(true);
    setNotice(null);
    setMap((m) => ({ ...m, fog_enabled: next }));
    const failure = await saveFogEnabled(supabase, map.id, next);
    setFogSaving(false);
    if (failure) {
      setMap((m) => ({ ...m, fog_enabled: !next }));
      setNotice(failure);
    }
  };

  const stopTool = () => {
    draw.setTool(null);
    setMeasureMode(null);
    setMeasureDrag(null);
    onVisionStop?.();
    setFogMode(null);
    setCalibrating(false);
    cancelToolStroke();
  };

  // Only one tool at a time: turning a vision tool on turns the fog tools and calibration off.
  const withExclusive = (v: VisionToolbarProps): VisionToolbarProps => {
    const clear = () => {
      draw.setTool(null);
      setFogMode(null);
      setCalibrating(false);
      cancelToolStroke();
    };
    return {
      ...v,
      viewAs: { ...v.viewAs, onChange: (id) => (id && clear(), v.viewAs.onChange(id)) },
      preview: { ...v.preview, onToggle: () => (clear(), v.preview.onToggle()) },
      lights: { ...v.lights, onToggle: () => (clear(), v.lights.onToggle()) },
    };
  };

  const areaRect = (drag: { start: CellPos; current: CellPos }): CellRect | null =>
    rectFromCells(drag.start, drag.current, gridDims.cols, gridDims.rows);

  const applyFogCell = (col: number, row: number, mode: 'reveal' | 'hide') => {
    const key = cellKey(col, row);
    if (paintedCellsRef.current.has(key)) return;
    paintedCellsRef.current.add(key);

    setMap((prev) => {
      const set = new Set(prev.fog_revealed_cells.map(([c, r]) => cellKey(c, r)));
      if (mode === 'reveal') set.add(key);
      else set.delete(key);
      const cells = Array.from(set).map((k) => k.split(',').map(Number) as [number, number]);
      persistFog(cells);
      return { ...prev, fog_revealed_cells: cells };
    });
  };

  // --- grid calibration (drag a 3x3 square to align the grid) -----------

  const finishCalibration = async (start: Point, end: Point) => {
    const width = Math.abs(end.x - start.x);
    const height = Math.abs(end.y - start.y);
    setCalibrationDrag(null);
    setCalibrating(false);
    const minDrag = 9 / viewRef.current.scale; // 9 screen px, whatever the zoom
    if (width < minDrag || height < minDrag || !naturalSize) return; // ignore accidental clicks

    const newCellSize = Math.round((width / 3 + height / 3) / 2);
    const originX = Math.min(start.x, end.x);
    const originY = Math.min(start.y, end.y);
    const newOffsetX = Math.round(phaseOf(originX, newCellSize));
    const newOffsetY = Math.round(phaseOf(originY, newCellSize));
    const dims = gridDimsFor(naturalSize.width, naturalSize.height, newCellSize, newOffsetX, newOffsetY);
    const newCols = Math.max(1, dims.cols);
    const newRows = Math.max(1, dims.rows);

    setMap((prev) => ({
      ...prev,
      grid_cell_size_px: newCellSize,
      grid_offset_x_px: newOffsetX,
      grid_offset_y_px: newOffsetY,
      grid_cols: newCols,
      grid_rows: newRows,
    }));

    await supabase
      .from('maps')
      .update({
        grid_cell_size_px: newCellSize,
        grid_offset_x_px: newOffsetX,
        grid_offset_y_px: newOffsetY,
        grid_cols: newCols,
        grid_rows: newRows,
      })
      .eq('id', map.id);
  };

  // --- pointer routing ----------------------------------------------------
  // Calibration takes priority, then fog painting, then token dragging -
  // only one of these is ever active at a time.

  const handleBoardPointerDown = (e: React.PointerEvent) => {
    if (pinching() || placementRef.current) return;
    onSelect(null);
    const point = pointFromEvent(e);
    if (measureMode === 'ping') {
      void live.sendPing(point.x, point.y).then((s) => {
        if (s !== 'ok') setNotice('Ping não enviado: canal ao vivo ainda não conectado. Aguarde alguns segundos e tente de novo.');
        else setNotice(null);
      });
      return;
    }
    if (measureMode) {
      measuringRef.current = true;
      setMeasureDrag({ start: point, current: point });
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      return;
    }
    if (draw.tool) {
      draw.down(e, point);
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        /* capture is a nicety */
      }
      return;
    }
    if (isDm && calibrating) {
      setCalibrationDrag({ start: point, current: point });
      return;
    }
    if (isDm && fogMode && fogTool === 'polygon') {
      polygon.down(e);
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        /* capture is a nicety */
      }
      return;
    }
    if (isDm && fogMode && fogTool !== 'brush') {
      if (e.button !== 0 || gridDims.cols <= 0) return;
      const c = cellFromPoint(point);
      const cell = clampToGrid(c.col, c.row);
      areaDragRef.current = { id: e.pointerId, start: cell, current: cell };
      setAreaDrag({ start: cell, current: cell });
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        /* capture is a nicety */
      }
      return;
    }
    if (isDm && fogMode) {
      paintingRef.current = true;
      strokeBaseRef.current = map.fog_revealed_cells as FogCell[];
      paintedCellsRef.current = new Set();
      const { col, row } = cellFromPoint(point);
      applyFogCell(col, row, fogMode);
    }
  };

  const handleBoardPointerMove = (e: React.PointerEvent) => {
    if (pinching()) return;
    const point = pointFromEvent(e);
    if (placementRef.current?.footprint) {
      const c = cellFromPoint(point);
      const cell = clampToGrid(c.col, c.row);
      setHoverCell((prev) => (prev?.col === cell.col && prev.row === cell.row ? prev : cell));
      return;
    }
    if (measuringRef.current) {
      setMeasureDrag((prev) => (prev ? { ...prev, current: point } : prev));
      return;
    }
    if (isDm && calibrating && calibrationDrag) {
      setCalibrationDrag((prev) => (prev ? { ...prev, current: point } : prev));
      return;
    }
    draw.move(e, point);
    polygon.move(point);
    const ad = areaDragRef.current;
    if (ad && ad.id === e.pointerId) {
      const c = cellFromPoint(point);
      ad.current = clampToGrid(c.col, c.row);
      setAreaDrag({ start: ad.start, current: ad.current });
      return;
    }
    if (isDm && fogMode && paintingRef.current) {
      const { col, row } = cellFromPoint(point);
      applyFogCell(col, row, fogMode);
    }
    if (draggingId) {
      const pointerCell = cellFromPoint(point);
      const { col, row } = clampToGrid(pointerCell.col, pointerCell.row);
      if (sel.moveGroup({ col, row })) return;
      setTokens((prev) => prev.map((t) => (t.id === draggingId ? { ...t, grid_col: col, grid_row: row } : t)));
    }
  };

  const handleBoardPointerUp = async (e: React.PointerEvent) => {
    if (pinching()) return;
    if (measuringRef.current) {
      measuringRef.current = false; // the line stays on screen until the next drag, Esc or another tool
      return;
    }
    if (isDm && calibrating && calibrationDrag) {
      await finishCalibration(calibrationDrag.start, pointFromEvent(e));
      return;
    }
    draw.up(e);
    polygon.up(e, pointFromEvent(e));
    const ad = areaDragRef.current;
    if (ad && ad.id === e.pointerId) {
      areaDragRef.current = null;
      setAreaDrag(null);
      const c = cellFromPoint(pointFromEvent(e));
      const end = clampToGrid(c.col, c.row);
      if (fogMode && fogTool === 'circle') {
        const radius = Math.hypot(end.col - ad.start.col, end.row - ad.start.row);
        const cells = cellsInCircle(ad.start, radius, gridDims.cols, gridDims.rows);
        commitFog(fogMode === 'reveal' ? revealCells(map.fog_revealed_cells, cells) : hideCells(map.fog_revealed_cells, cells));
        return;
      }
      const rect = rectFromCells(ad.start, end, gridDims.cols, gridDims.rows);
      if (rect && fogMode) {
        commitFog(fogMode === 'reveal' ? revealRect(map.fog_revealed_cells, rect) : hideRect(map.fog_revealed_cells, rect));
      }
      return;
    }
    if (paintingRef.current) {
      paintingRef.current = false;
      const base = strokeBaseRef.current;
      strokeBaseRef.current = null;
      if (base && paintedCellsRef.current.size > 0 && !sameCells(base, map.fog_revealed_cells)) setFogHistory((h) => pushFogHistory(h, base));
    }

    if (draggingId) {
      const origin = dragOriginRef.current?.id === draggingId ? dragOriginRef.current : null;
      dragOriginRef.current = null;
      const token = tokens.find((t) => t.id === draggingId);
      setDraggingId(null);
      if (!token) return;
      const pointerCell = cellFromPoint(pointFromEvent(e));
      const { col, row } = clampToGrid(pointerCell.col, pointerCell.row);
      if (await sel.dropGroup({ col, row })) return;
      if (!shouldPersistTokenMove(origin, { col, row })) {
        // Dropped back on the origin: make sure the state is exactly there.
        if (origin) revertToken(origin);
        return;
      }
      const wallProblem = moveApproval?.wallProblem(token, col, row) ?? null;
      if (wallProblem) {
        if (origin) revertToken(origin);
        setNotice(wallProblem);
        return;
      }
      if (moveApproval?.needsApproval(token)) {
        // The token stays where it is for everyone: the drop only asks the game master.
        if (origin) revertToken(origin);
        const problem = moveApproval.onDrop(token, col, row);
        setNotice(problem);
        return;
      }
      setTokens((prev) => prev.map((t) => (t.id === token.id ? { ...t, grid_col: col, grid_row: row } : t)));
      // select() so a write the database refused (0 rows, no error) is not taken for a move.
      const { data: moved, error } = await supabase.from('tokens').update({ grid_col: col, grid_row: row }).eq('id', token.id).select('id');
      if (error || !moved || moved.length === 0) {
        if (origin) revertToken(origin);
        setNotice('Could not move the token.');
        return;
      }
      onTokenMoved?.();
      if (origin) sel.recordMove([{ id: token.id, from: { col: origin.col, row: origin.row }, to: { col, row } }]);
    }
  };

  const revertToken = (origin: DragOrigin) =>
    setTokens((prev) => prev.map((t) => (t.id === origin.id ? { ...t, grid_col: origin.col, grid_row: origin.row } : t)));

  // Abort a token drag (pointercancel / Escape): put the token back on its origin cell.
  const cancelTokenDrag = () => {
    const origin = dragOriginRef.current;
    dragOriginRef.current = null;
    sel.cancelGroup();
    if (origin) revertToken(origin);
    setDraggingId(null);
  };

  const canDragToken = (token: TokenRow) => isDm || (token.owner_user_id === userId && !token.locked);
  rotateRef.current = (deltaY, fine) => {
    const token = tokens.find((t) => t.id === selectedId);
    if (!token || !canDragToken(token)) return false;
    const next = stepRotation(token.rotation ?? 0, deltaY > 0 ? 1 : -1, fine);
    setTokens((prev) => prev.map((t) => (t.id === token.id ? { ...t, rotation: next } : t)));
    if (rotateSaveRef.current) clearTimeout(rotateSaveRef.current);
    rotateSaveRef.current = setTimeout(async () => {
      const { error } = await supabase.from('tokens').update({ rotation: next }).eq('id', token.id);
      if (error) setNotice('Could not save the rotation.');
    }, 300);
    return true;
  };

  const handleTokenPointerDown = (token: TokenRow) => (e: React.PointerEvent) => {
    if (calibrating || fogMode || measureMode || draw.tool || pinching() || placementRef.current) return; // those modes own the board while active
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragOriginRef.current = { id: token.id, col: token.grid_col, row: token.grid_row };
    sel.beginGroup(token);
    setDraggingId(token.id);
  };

  // Resolved on the client so tokens created after the page loaded (arriving
  // via realtime) get their image too. getPublicUrl is a pure string build.
  // Art from the private adventure bucket only has a signed URL (made by the page); a token that
  // arrives later through realtime shows the colored circle until the page reloads.
  // A monster token with no uploaded image shows the bundled art of its monster, if there is any.
  const tokenImageUrl = (token: TokenRow) =>
    tokenArtUrl(
      token,
      token.image_path
        ? (tokenImageUrls[token.image_path] ??
            (token.image_bucket === 'adventure-assets'
              ? null
              : supabase.storage.from('tokens').getPublicUrl(token.image_path).data.publicUrl))
        : null,
    );

  const tokenModes = vision?.tokenModes ?? null;
  const visibleTokens = !vision
    ? tokens.filter((t) => isDm || !map.fog_enabled || revealedSet.has(cellKey(t.grid_col, t.grid_row)))
    : tokenModes
      ? tokens.filter((t) => t.id in tokenModes)
      : tokens;

  // Several selected tokens, group move, copy/paste, undo of the last move, Delete (see useBoardEditing).
  const sel = useBoardEditing({
    supabase,
    map,
    tokens,
    visibleTokens,
    setTokens,
    isDm,
    userId,
    gridDims,
    selectedId,
    onSelect,
    needsApproval: (t) => !!moveApproval?.needsApproval(t),
    onTokenMoved,
    setNotice,
    pointFromClient: pointFromEvent,
    busy: draggingId !== null || toolActive || placing,
  });

  // Tremorsense only locates: no combat overlay. As a player, the DM never sees exact hit points.
  const overlayFor = (id: string) => {
    const o = combatOverlay?.[id];
    if (!o) return undefined;
    if (tokenModes?.[id] === 'tremor') return undefined;
    return vision?.asPlayer ? { ...o, hpFraction: null } : o;
  };

  // --- rendering helpers ----------------------------------------------------

  const gridLines = useMemo(() => {
    if (!naturalSize) return { vertical: [], horizontal: [] };
    const startX = phaseOf(offsetX, cellSize);
    const startY = phaseOf(offsetY, cellSize);
    const vertical: number[] = [];
    for (let x = startX; x <= boardWidth; x += cellSize) vertical.push(x);
    const horizontal: number[] = [];
    for (let y = startY; y <= boardHeight; y += cellSize) horizontal.push(y);
    return { vertical, horizontal };
  }, [naturalSize, offsetX, offsetY, cellSize, boardWidth, boardHeight]);

  const calibrationRect = useMemo(() => {
    if (!calibrationDrag) return null;
    const { start, current } = calibrationDrag;
    return {
      x: Math.min(start.x, current.x),
      y: Math.min(start.y, current.y),
      width: Math.abs(current.x - start.x),
      height: Math.abs(current.y - start.y),
    };
  }, [calibrationDrag]);

  return (
    <BoardToolbar
        online={live.online.map((u) => ({ ...u, color: colorForUser(u.userId) }))}
        isDm={isDm}
        isLive={isLive}
        fogEnabled={map.fog_enabled}
        fogSaving={fogSaving}
        calibrating={calibrating}
        fogMode={fogMode}
        fogTool={fogTool}
        gridCols={gridDims.cols}
        revealedCount={map.fog_revealed_cells.length}
        undoDepth={fogHistory.length}
        hint={toolHint({
          placementMessage: placing ? (placement?.message ?? 'Click a cell to place the monsters. Esc to cancel.') : null,
          calibrating,
          fogMode,
          fogTool,
          drawTool: draw.tool,
          fogEnabled: map.fog_enabled,
          visionTool: visionHint?.tool ?? null,
          previewLabel: visionHint?.previewLabel ?? null,
          viewAsName: visionHint?.viewAsName ?? null,
        })}
        vision={visionTools ? withExclusive(visionTools) : null}
        onOpenVisionSettings={isDm && !visionTools ? onOpenVisionSettings : null}
        zoom={{
          canOut: view.scale > MIN_SCALE,
          canIn: view.scale < MAX_SCALE,
          onOut: () => zoomBy(1 / 1.25),
          onIn: () => zoomBy(1.25),
          onFit: resetView,
        }}
        onToggleCalibrate={() => {
          onVisionStop?.();
          setCalibrating((v) => !v);
          draw.setTool(null);
          setMeasureMode(null);
          setMeasureDrag(null);
          setFogMode(null);
          cancelToolStroke();
        }}
        onFogMode={(kind) => {
          onVisionStop?.();
          setFogMode(fogMode === kind ? null : kind);
          draw.setTool(null);
          setMeasureMode(null);
          setMeasureDrag(null);
          setCalibrating(false);
          cancelToolStroke();
        }}
        onToggleCircle={() => {
          setFogTool((t) => (t === 'circle' ? 'area' : 'circle'));
          cancelToolStroke();
        }}
        onTogglePolygon={() => {
          setFogTool((t) => (t === 'polygon' ? 'area' : 'polygon'));
          cancelToolStroke();
        }}
        onToggleBrush={() => {
          setFogTool((t) => (t === 'brush' ? 'area' : 'brush'));
          cancelToolStroke();
        }}
        onToggleFog={() => void toggleFog()}
        onWholeMap={(kind) => commitFog(kind === 'reveal' ? revealAll(gridDims.cols, gridDims.rows) : hideAll())}
        onUndo={undoFog}
        onStop={stopTool}
        draw={{
          ...draw.controls,
          onTool: (t) => {
            stopTool();
            draw.setTool(t);
          },
        }}
        measure={{
          mode: measureMode,
          size: measureSize,
          onMode: (m) => {
            onVisionStop?.();
            setMeasureMode(m);
            setMeasureDrag(null);
            if (m) {
              draw.setTool(null);
              setFogMode(null);
              setCalibrating(false);
              cancelToolStroke();
            }
          },
          onSize: setMeasureSize,
        }}
    >

      {notice && (
        <p role="alert" className="text-sm text-danger-soft">
          {notice}
        </p>
      )}

      {!naturalSize ? (
        <div className="flex h-[70dvh] min-h-[20rem] items-center justify-center rounded-md lg:h-auto lg:min-h-0 lg:flex-1 border border-line text-aux text-mist">
          Loading map...
        </div>
      ) : (
        <div
          ref={viewportRef}
          data-dice-table
          className="relative h-[70dvh] min-h-[20rem] min-w-0 overflow-hidden lg:h-auto lg:min-h-0 lg:flex-1 rounded-md border border-line"
          // touch-action none: one finger pans / paints / drags and two fingers
          // pinch, all handled here instead of the browser scrolling the page.
          style={{ touchAction: 'none' }}
          onPointerDownCapture={onViewportPointerDownCapture}
          onPointerMoveCapture={onViewportPointerMoveCapture}
          onPointerUpCapture={onViewportPointerEndCapture}
          onPointerCancelCapture={onViewportPointerEndCapture}
        >
          <div
            ref={boardRef}
            className="relative select-none"
            style={{
              width: boardWidth,
              height: boardHeight,
              cursor: calibrating || placing || measureMode || draw.tool || (fogMode && fogTool !== 'brush') ? 'crosshair' : undefined,
              touchAction: 'none',
              transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.scale})`,
              transformOrigin: '0 0',
            }}
            onPointerDown={handleBoardPointerDown}
            onPointerMove={handleBoardPointerMove}
            onPointerUp={handleBoardPointerUp}
            onPointerCancel={() => {
              areaDragRef.current = null;
              setAreaDrag(null);
              polygon.abortPress();
              draw.cancelStroke();
              cancelTokenDrag();
            }}
            onPointerLeave={() => {
              paintingRef.current = false;
            }}
          >
            {isVideoPath(map.image_path) ? (
              <video
                src={mapImageUrl}
                width={boardWidth}
                height={boardHeight}
                className="pointer-events-none absolute inset-0"
                autoPlay
                loop
                muted
                playsInline
                aria-label={map.name}
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={mapImageUrl}
                alt={map.name}
                width={boardWidth}
                height={boardHeight}
                className="pointer-events-none absolute inset-0"
                draggable={false}
              />
            )}

            {/* grid lines */}
            <svg className="pointer-events-none absolute inset-0" width={boardWidth} height={boardHeight}>
              {gridLines.vertical.map((x) => (
                <line key={`v${x}`} x1={x} y1={0} x2={x} y2={boardHeight} stroke="rgba(255,255,255,0.15)" />
              ))}
              {gridLines.horizontal.map((y) => (
                <line key={`h${y}`} x1={0} y1={y} x2={boardWidth} y2={y} stroke="rgba(255,255,255,0.15)" />
              ))}
            </svg>

            {draw.layer({ width: boardWidth, height: boardHeight, showPrivate: !vision?.asPlayer })}

            {/* fog of war: one SVG layer, below the tokens */}
            <VisionLayer
              cols={gridDims.cols}
              rows={gridDims.rows}
              cell={{ size: cellSize, offsetX, offsetY }}
              width={boardWidth}
              height={boardHeight}
              paint={paint}
            />
            {overlay?.({ cellSize, offsetX, offsetY, width: boardWidth, height: boardHeight })}
            {layers?.below({ cellSize, offsetX, offsetY, width: boardWidth, height: boardHeight })}

            {visibleTokens.map((token) => {
              const { x, y } = pixelOfCell(token.grid_col, token.grid_row);
              const sizePx = token.size_cells * cellSize;
              // A Tiny creature (size_cells < 1) still occupies a single grid
              // cell per the D&D rules - only its token art is drawn smaller,
              // so center it in that cell instead of pinning it to the corner.
              const centering = Math.max(0, (cellSize - sizePx) / 2);
              return (
                <TokenView
                  key={token.id}
                  token={token}
                  left={x + centering}
                  top={y + centering}
                  sizePx={sizePx}
                  canDrag={canDragToken(token)}
                  isDm={isDm && !vision?.asPlayer}
                  imageUrl={tokenImageUrl(token)}
                  selected={selectedId === token.id || sel.isSelected(token.id)}
                  overlay={overlayFor(token.id)}
                  mode={tokenModes?.[token.id]}
                  sensesHint={
                    vision && !isDm && token.owner_user_id === userId
                      ? formatSenses(parseSenses(token.senses)) || undefined
                      : undefined
                  }
                  onSelect={(e) => sel.onTokenClick(token.id, e)}
                  dragging={draggingId === token.id}
                  onPointerDown={handleTokenPointerDown(token)}
                />
              );
            })}

            {layers?.above({ cellSize, offsetX, offsetY, width: boardWidth, height: boardHeight })}
            {moveApproval?.overlay}
            {sel.overlay}
            {/* map lights: a small mark per source, for the game master's own view only */}
            {lightMarkers?.map((l) => {
              const { x, y } = pixelOfCell(l.col, l.row);
              const d = Math.max(10, Math.min(18, cellSize * 0.35)) / view.scale;
              return (
                <span
                  key={l.id}
                  data-testid="light-marker"
                  title={`${l.label || (l.kind === 'darkness' ? 'Darkness' : 'Light')} (game master only)`}
                  className="pointer-events-none absolute rounded-full border border-ink"
                  style={{
                    left: x + cellSize / 2 - d / 2,
                    top: y + cellSize / 2 - d / 2,
                    width: d,
                    height: d,
                    background: l.kind === 'darkness' ? '#6d28d9' : '#E8873A',
                    boxShadow: l.kind === 'darkness' ? '0 0 0 2px rgba(109,40,217,0.35)' : '0 0 0 2px rgba(232,135,58,0.35)',
                  }}
                />
              );
            })}

            {/* pins of an installed scene: the number is the one in the "Scene notes" panel */}
            {pinMarkers?.map((p, i) => {
              const { x, y } = pixelOfCell(p.cell[0], p.cell[1]);
              const d = Math.max(16, Math.min(26, cellSize * 0.42 * view.scale)) / view.scale;
              return (
                <span
                  key={p.key}
                  data-testid="pin-marker"
                  className="num pointer-events-none absolute flex items-center justify-center rounded-full border border-ink bg-teal font-semibold text-ink"
                  style={{ left: x, top: y, width: d, height: d, fontSize: d * 0.6 }}
                >
                  <span aria-hidden>{i + 1}</span>
                  <span className="sr-only">
                    Pin {i + 1}: {p.name}
                  </span>
                </span>
              );
            })}

            {/* area of the spell being prepared: under the pointer while its point is chosen, then where it was put */}
            {(() => {
              const cells = (hoverCell && placement?.footprint ? placement.footprint(hoverCell.col, hoverCell.row) : areaPreview) ?? [];
              if (cells.length === 0) return null;
              return (
                <svg className="pointer-events-none absolute inset-0 z-[21]" width={boardWidth} height={boardHeight} data-testid="spell-area">
                  {cells.map((c) => {
                    const tl = pixelOfCell(c.col, c.row);
                    return <rect key={`${c.col},${c.row}`} x={tl.x} y={tl.y} width={cellSize} height={cellSize} fill="#E8873A" fillOpacity={0.3} stroke="#E8873A" strokeWidth={1 / view.scale} />;
                  })}
                </svg>
              );
            })()}

            {/* pings from anyone on the map, gone after three seconds */}
            {live.pings.length > 0 && (
              <svg className="pointer-events-none absolute inset-0" width={boardWidth} height={boardHeight} data-testid="pings">
                {live.pings.map((pg) => {
                  const c = colorForUser(pg.userId);
                  const r = cellSize * 0.9;
                  return (
                    <g key={pg.id}>
                      <circle cx={pg.x} cy={pg.y} r={r * 0.2} fill={c} />
                      <circle cx={pg.x} cy={pg.y} r={r * 0.3} fill="none" stroke={c} strokeWidth={4 / view.scale}>
                        <animate attributeName="r" from={r * 0.3} to={r} dur="1s" repeatCount="3" />
                        <animate attributeName="opacity" from="1" to="0" dur="1s" repeatCount="3" />
                      </circle>
                      <text x={pg.x + r * 0.3} y={pg.y - r * 0.3} fontSize={14 / view.scale} fill="white" stroke="black" strokeWidth={3 / view.scale} paintOrder="stroke">
                        {pg.name}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}

            {/* ruler / area template: local overlay, nothing is saved */}
            {measureMode && measureMode !== 'ping' && measureDrag && (() => {
              const toCell = (pt: Point): Pt => ({ x: (pt.x - offsetX) / cellSize, y: (pt.y - offsetY) / cellSize });
              const px = (c: Pt) => ({ x: offsetX + c.x * cellSize, y: offsetY + c.y * cellSize });
              const fs = 14 / view.scale;
              const sw = 2 / view.scale;
              const label = (x: number, y: number, text: string) => (
                <text x={x + 8 / view.scale} y={y - 8 / view.scale} fontSize={fs} fill="white" stroke="black" strokeWidth={3 / view.scale} paintOrder="stroke" data-testid="measure-label">
                  {text}
                </text>
              );
              if (measureMode === 'ruler') {
                const a = snapPoint(toCell(measureDrag.start), 'center');
                const b = snapPoint(toCell(measureDrag.current), 'center');
                const pa = px(a);
                const pb = px(b);
                const dist = rulerDistance({ col: Math.floor(a.x), row: Math.floor(a.y) }, { col: Math.floor(b.x), row: Math.floor(b.y) });
                return (
                  <svg className="pointer-events-none absolute inset-0" width={boardWidth} height={boardHeight}>
                    <line x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} stroke="#3FB6A8" strokeWidth={sw * 1.5} strokeLinecap="round" />
                    <circle cx={pa.x} cy={pa.y} r={4 / view.scale} fill="#3FB6A8" />
                    {label(pb.x, pb.y, formatDistance(dist))}
                  </svg>
                );
              }
              const snap = measureMode === 'sphere' || measureMode === 'cone' ? 'corner' : 'center';
              const origin = snapPoint(toCell(measureDrag.start), snap);
              const aim = toCell(measureDrag.current);
              const cells = templateCells({ shape: measureMode, origin, aim, size: measureSize, width: 1 }, gridDims.cols, gridDims.rows);
              const po = px(origin);
              return (
                <svg className="pointer-events-none absolute inset-0" width={boardWidth} height={boardHeight}>
                  {cells.map((c) => {
                    const tl = pixelOfCell(c.col, c.row);
                    return <rect key={`${c.col},${c.row}`} x={tl.x} y={tl.y} width={cellSize} height={cellSize} fill="#E8873A" fillOpacity={0.3} stroke="#E8873A" strokeWidth={sw / 2} />;
                  })}
                  <circle cx={po.x} cy={po.y} r={4 / view.scale} fill="#E8873A" />
                  {label(po.x, po.y, `${cells.length} cells - ${formatDistance(measureSize * 5)}`)}
                </svg>
              );
            })()}

            {polygon.overlay}

            {/* area fog preview: the rectangle and its cell count */}
            {areaDrag && fogMode && fogTool === 'circle' && (() => {
              const radius = Math.hypot(areaDrag.current.col - areaDrag.start.col, areaDrag.current.row - areaDrag.start.row);
              const c = pixelOfCell(areaDrag.start.col, areaDrag.start.row);
              const color = fogMode === 'reveal' ? '#3FB6A8' : '#E8873A';
              return (
                <svg className="pointer-events-none absolute inset-0" width={boardWidth} height={boardHeight}>
                  <circle cx={c.x + cellSize / 2} cy={c.y + cellSize / 2} r={(radius + 0.5) * cellSize} fill={color} fillOpacity={0.2} stroke={color} strokeWidth={2 / view.scale} />
                </svg>
              );
            })()}
            {areaDrag && fogMode && fogTool !== 'circle' && (() => {
              const rect = areaRect(areaDrag);
              if (!rect) return null;
              const tl = pixelOfCell(rect.minCol, rect.minRow);
              const w = (rect.maxCol - rect.minCol + 1) * cellSize;
              const h = (rect.maxRow - rect.minRow + 1) * cellSize;
              const color = fogMode === 'reveal' ? '#3FB6A8' : '#E8873A';
              const fs = 14 / view.scale;
              return (
                <svg className="pointer-events-none absolute inset-0" width={boardWidth} height={boardHeight}>
                  <rect x={tl.x} y={tl.y} width={w} height={h} fill={color} fillOpacity={0.2} stroke={color} strokeWidth={2 / view.scale} />
                  <text x={tl.x + 4 / view.scale} y={tl.y + fs + 2 / view.scale} fontSize={fs} fill="white" stroke="black" strokeWidth={3 / view.scale} paintOrder="stroke" data-testid="area-count">
                    {rectCellCount(rect)}
                  </text>
                </svg>
              );
            })()}

            {/* calibration preview: the dragged rectangle subdivided into 3x3 so
                the DM can line it up against the map's printed grid before releasing */}
            {calibrationRect && (
              <svg className="pointer-events-none absolute inset-0" width={boardWidth} height={boardHeight}>
                <rect
                  x={calibrationRect.x}
                  y={calibrationRect.y}
                  width={calibrationRect.width}
                  height={calibrationRect.height}
                  fill="rgba(63,182,168,0.15)"
                  stroke="#3FB6A8"
                  strokeWidth={2}
                />
                {[1, 2].map((i) => (
                  <line
                    key={`cv${i}`}
                    x1={calibrationRect.x + (calibrationRect.width * i) / 3}
                    y1={calibrationRect.y}
                    x2={calibrationRect.x + (calibrationRect.width * i) / 3}
                    y2={calibrationRect.y + calibrationRect.height}
                    stroke="#3FB6A8"
                    strokeDasharray="4 4"
                  />
                ))}
                {[1, 2].map((i) => (
                  <line
                    key={`ch${i}`}
                    x1={calibrationRect.x}
                    y1={calibrationRect.y + (calibrationRect.height * i) / 3}
                    x2={calibrationRect.x + calibrationRect.width}
                    y2={calibrationRect.y + (calibrationRect.height * i) / 3}
                    stroke="#3FB6A8"
                    strokeDasharray="4 4"
                  />
                ))}
              </svg>
            )}
          </div>

          {sel.status}

          {/* Lives over the map, not in the toolbar, so a changing line never resizes the viewport mid-drag. */}
          {polygon.drawing && (
            <div role="status" className="pointer-events-none absolute left-2 top-2 rounded bg-ink/90 px-2 py-1 text-aux text-bone">
              {polygon.canClose
                ? `${polygon.cellCount} cells. Click the first corner or press Enter to ${fogMode}, Esc to cancel.`
                : 'Click the next corner. Backspace takes the last one back, Esc cancels.'}
            </div>
          )}
          {areaDrag && fogMode && areaRect(areaDrag) && (
            <div
              role="status"
              className="pointer-events-none absolute left-2 top-2 rounded bg-ink/90 px-2 py-1 text-aux text-bone"
            >
              {rectCellCount(areaRect(areaDrag)!)} cells. Release to {fogMode}, Esc to cancel.
            </div>
          )}
        </div>
      )}
    </BoardToolbar>
  );
}
