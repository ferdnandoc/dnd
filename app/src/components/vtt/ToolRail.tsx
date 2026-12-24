'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { OPEN_SECTION_EVENT, browserStorage } from '@/lib/collapsedSections';
import {
  nextRailIndex,
  railActive,
  railEntries,
  railMeta,
  railTitle,
  readRailCollapsed,
  sectionTarget,
  writeRailCollapsed,
  type RailId,
} from '@/lib/toolRail';
import { DrawFlyout, FogFlyout, Flyout, MeasureFlyout, VisionFlyout, btn, idle } from './RailFlyouts';
import type { BoardToolbarProps } from './BoardToolbar';

/**
 * Vertical tool rail on the left edge of the map. Fog of war and combat come first (the tools the
 * game master keeps at hand); measure, vision and the rest follow; zoom sits at the bottom.
 * Entries are actions (select, grid), flyouts (a submenu beside the rail that closes on an outside
 * click or Esc, giving focus back to its button) or side panel sections (Combat, Walls, Overlays:
 * the rail opens the section and moves focus to it). The collapsed state is remembered.
 */

const ICONS: Record<RailId, string> = {
  select: 'M5 3l14 7-6 2-2 6z',
  fog: 'M7 18a4 4 0 010-8 5 5 0 019.5-1A4.5 4.5 0 0117 18z',
  combat: 'M5 19L19 5M14 5h5v5M19 19L5 5M10 5H5v5',
  measure: 'M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2',
  draw: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  vision: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z',
  grid: 'M4 4h16v16H4zM9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16',
  walls: 'M3 5h18v14H3zM3 12h18M9 5v7M15 12v7',
  overlays: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
};

function Icon({ id }: { id: RailId }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      <path d={ICONS[id]} />
    </svg>
  );
}

export function ToolRail({
  p,
  onAskWhole,
  onNote,
  children,
}: {
  p: BoardToolbarProps;
  onAskWhole: (kind: 'reveal' | 'hide') => void;
  /** A short message when a side section is not on this screen. */
  onNote: (text: string) => void;
  children?: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [openId, setOpenId] = useState<RailId | null>(null);
  const railRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCollapsed(readRailCollapsed(browserStorage()));
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      writeRailCollapsed(browserStorage(), !c);
      return !c;
    });
    setOpenId(null);
  };

  const buttonFor = useCallback(
    (id: RailId) => railRef.current?.querySelector<HTMLElement>(`[data-rail-item="${id}"]`) ?? null,
    [],
  );
  const closeFlyout = useCallback(
    (returnFocus: boolean) => {
      setOpenId((cur) => {
        if (cur && returnFocus) buttonFor(cur)?.focus();
        return null;
      });
    },
    [buttonFor],
  );

  // A flyout closes on an outside press and on Esc (capture phase, so the board's own Esc handler
  // sees it as handled and does not also stop the active tool).
  useEffect(() => {
    if (!openId) return;
    const onDown = (e: PointerEvent) => {
      if (!railRef.current?.contains(e.target as Node)) setOpenId(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      closeFlyout(true);
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [openId, closeFlyout]);

  const v = p.vision ?? null;
  const hasVision = !!v || !!p.onOpenVisionSettings;
  const ids = railEntries({ isDm: p.isDm, hasVision, hasMeasure: !!p.measure });
  const active = railActive({
    calibrating: p.calibrating,
    fogMode: p.fogMode,
    measureMode: p.measure?.mode ?? null,
    drawTool: p.draw.tool,
    previewActive: !!v?.preview.active,
    lightsOpen: !!v?.lights.open,
    viewAs: !!v?.viewAs.value,
    showLighting: !!v?.showLighting.value,
  });

  const openSection = (id: RailId) => {
    const t = sectionTarget(id);
    if (!t) return;
    setOpenId(null);
    window.dispatchEvent(new CustomEvent(OPEN_SECTION_EVENT, { detail: t.section }));
    window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>(`[aria-controls="${t.controls}"]`);
      if (!el) {
        onNote(`${railMeta(id).label} is not available on this screen right now.`);
        return;
      }
      el.scrollIntoView({ block: 'nearest' });
      el.focus();
    }, 60);
  };

  const onItem = (id: RailId) => {
    const meta = railMeta(id);
    if (meta.kind === 'flyout') {
      setOpenId((cur) => (cur === id ? null : id));
      return;
    }
    setOpenId(null);
    if (id === 'select') p.onStop();
    else if (id === 'grid') p.onToggleCalibrate();
    else openSection(id);
  };

  const onRailKeyDown = (e: React.KeyboardEvent) => {
    const target = e.target as HTMLElement;
    if (!target.hasAttribute('data-rail-item')) return;
    const items = Array.from(railRef.current?.querySelectorAll<HTMLElement>('[data-rail-item]') ?? []);
    const i = items.indexOf(target);
    const next = nextRailIndex(i, items.length, e.key);
    if (next === null) return;
    e.preventDefault();
    items[next]?.focus();
  };

  const label = (id: RailId) => (
    <span className={collapsed ? 'hidden' : 'hidden md:inline'}>{railMeta(id).label}</span>
  );

  const flyoutFor = (id: RailId) => {
    if (id === 'measure' && p.measure) {
      return (
        <Flyout id="rail-flyout-measure" label="Measure">
          <MeasureFlyout measure={p.measure} onClose={() => closeFlyout(false)} />
        </Flyout>
      );
    }
    if (id === 'draw') {
      return (
        <Flyout id="rail-flyout-draw" label="Draw">
          <DrawFlyout draw={p.draw} isDm={p.isDm} onClose={() => closeFlyout(false)} />
        </Flyout>
      );
    }
    if (id === 'fog') {
      return (
        <Flyout id="rail-flyout-fog" label="Fog of war">
          <FogFlyout
            fogEnabled={p.fogEnabled}
            fogSaving={p.fogSaving}
            fogMode={p.fogMode}
            fogTool={p.fogTool}
            gridCols={p.gridCols}
            revealedCount={p.revealedCount}
            undoDepth={p.undoDepth}
            onFogMode={p.onFogMode}
            onToggleBrush={p.onToggleBrush}
            onToggleCircle={p.onToggleCircle}
            onTogglePolygon={p.onTogglePolygon}
            onToggleFog={p.onToggleFog}
            onAskWhole={(kind) => {
              setOpenId(null);
              onAskWhole(kind);
            }}
            onUndo={p.onUndo}
            onClose={() => closeFlyout(false)}
          />
        </Flyout>
      );
    }
    if (id === 'vision') {
      return (
        <Flyout id="rail-flyout-vision" label="Vision">
          <VisionFlyout vision={v} onOpenVisionSettings={p.onOpenVisionSettings} onClose={() => closeFlyout(false)} />
        </Flyout>
      );
    }
    return null;
  };

  const zoomBtn = `${btn} min-w-11 text-body ${idle} disabled:opacity-40`;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 gap-2">
      <div
        ref={railRef}
        role="toolbar"
        aria-label="Map tools"
        aria-orientation="vertical"
        onKeyDown={onRailKeyDown}
        className="panel-bar relative z-20 flex shrink-0 flex-col gap-1 self-start p-1 lg:self-stretch"
      >
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expand the tool rail' : 'Collapse the tool rail'}
          title={collapsed ? 'Show tool names' : 'Hide tool names'}
          className={`${btn} ${idle} text-mist`}
        >
          <span aria-hidden>{collapsed ? '»' : '«'}</span>
        </button>
        {ids.map((id) => {
          const meta = railMeta(id);
          const isFlyout = meta.kind === 'flyout';
          const open = openId === id;
          const isOn = active[id];
          const ember = id === 'fog' || id === 'vision' ? 'bg-ember text-ink hover:bg-ember-hover' : 'bg-teal text-ink hover:bg-teal-hover';
          return (
            <div key={id} className="relative flex flex-col">
              <button
                type="button"
                data-rail-item={id}
                aria-label={meta.label}
                aria-haspopup={isFlyout ? 'true' : undefined}
                aria-expanded={isFlyout ? open : undefined}
                aria-controls={isFlyout && open ? `rail-flyout-${id}` : undefined}
                aria-pressed={meta.kind === 'action' ? isOn : undefined}
                title={railTitle(id)}
                onClick={() => onItem(id)}
                className={`${btn} w-full justify-start gap-2 ${isOn ? ember : open ? 'bg-slate-hover text-bone' : idle}`}
              >
                <Icon id={id} />
                {label(id)}
                {isFlyout && isOn && <span className="sr-only"> (active)</span>}
              </button>
              {open && flyoutFor(id)}
            </div>
          );
        })}
        <div className="mt-auto flex flex-col gap-1 border-t border-line pt-1" role="group" aria-label="Zoom">
          <button type="button" onClick={p.zoom.onIn} disabled={!p.zoom.canIn} aria-label="Zoom in" title="Zoom in" className={zoomBtn}>
            +
          </button>
          <button type="button" onClick={p.zoom.onOut} disabled={!p.zoom.canOut} aria-label="Zoom out" title="Zoom out" className={zoomBtn}>
            −
          </button>
          <button type="button" onClick={p.zoom.onFit} aria-label="Fit map to view" title="Fit map to view" className={`${btn} ${idle}`}>
            Fit
          </button>
        </div>
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">{children}</div>
    </div>
  );
}
