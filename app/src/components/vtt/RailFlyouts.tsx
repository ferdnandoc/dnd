'use client';

import { useState, type ReactNode } from 'react';
import {
  LIGHTS_NEED_DYNAMIC,
  lightsButtonTitle,
  previewState,
  undoState,
  visionCountText,
  visionCountTitle,
  wholeMapReason,
  type FogMode,
  type FogTool,
} from '@/lib/mapToolbar';
import { DRAW_COLORS, DRAW_WIDTHS } from '@/lib/mapDrawings';
import { compactSelectClasses } from '@/components/ui/styles';
import { TEMPLATE_LABEL, TEMPLATE_SHAPES, type TemplateShape } from '@/lib/measure';
import type { VisionToolbarProps } from './BoardToolbar';
import type { DrawControls } from './useDrawTool';

export const focus =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal';
export const btn = `inline-flex min-h-11 items-center justify-center rounded px-2.5 text-aux font-semibold transition-colors md:min-h-10 ${focus}`;
export const idle = 'text-bone hover:bg-slate-hover';
const disabledLook = 'cursor-not-allowed opacity-50';

/** The submenu panel beside the rail. */
export function Flyout({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div
      id={id}
      role="group"
      aria-label={label}
      className="panel-bar absolute left-full top-0 z-30 ml-1 flex w-max max-w-[min(20rem,calc(100vw-5rem))] flex-col gap-1 p-1.5 shadow-lg"
    >
      <p className="px-1.5 text-aux text-mist" aria-hidden>
        {label}
      </p>
      {children}
    </div>
  );
}

const row = 'flex flex-wrap items-center gap-1';

export function MeasureFlyout({
  measure,
  onClose,
}: {
  measure: { mode: 'ruler' | 'ping' | TemplateShape | null; size: number; onMode: (m: 'ruler' | 'ping' | TemplateShape | null) => void; onSize: (n: number) => void };
  onClose: () => void;
}) {
  return (
    <>
      <div className={row}>
        {(['ruler', 'ping', ...TEMPLATE_SHAPES] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={measure.mode === m}
            onClick={() => {
              measure.onMode(measure.mode === m ? null : m);
              // Templates keep the menu open so the size can be set; the ruler and ping hand the map back.
              if (m === 'ruler' || m === 'ping') onClose();
            }}
            title={
              m === 'ruler'
                ? 'Ruler: drag to measure (5-10-5 diagonals). Esc to stop.'
                : m === 'ping'
                  ? 'Ping: click the map to point everyone at a spot. Esc to stop.'
                  : `${TEMPLATE_LABEL[m]} template: drag from the origin. Esc to stop.`
            }
            className={`${btn} ${measure.mode === m ? 'bg-teal text-ink hover:bg-teal-hover' : idle}`}
          >
            {m === 'ruler' ? 'Ruler' : m === 'ping' ? 'Ping' : TEMPLATE_LABEL[m]}
          </button>
        ))}
      </div>
      {measure.mode && measure.mode !== 'ruler' && measure.mode !== 'ping' && (
        <label className="flex items-center gap-1 px-1 text-aux text-mist">
          Size
          <input
            type="number"
            min={1}
            max={60}
            value={measure.size}
            onChange={(e) => measure.onSize(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
            className="w-14 rounded-md border border-line bg-slate px-1 py-0.5 text-body"
            aria-label="Template size in cells"
          />
        </label>
      )}
    </>
  );
}

export function DrawFlyout({ draw, isDm, onClose }: { draw: DrawControls; isDm: boolean; onClose: () => void }) {
  const [asking, setAsking] = useState(false);
  const picked = 'bg-slate-hover text-bone ring-1 ring-inset ring-line-strong';
  const plain = 'text-mist hover:bg-slate-hover';
  const none = draw.clearable === 0;
  return (
    <>
      <div className={row}>
        {(['pen', 'eraser'] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={draw.tool === t}
            title={
              t === 'pen' ? 'Drag to draw on the map. Esc to stop.' : `Drag over ${isDm ? 'any drawing' : 'your own drawings'} to erase it. Esc to stop.`
            }
            onClick={() => {
              draw.onTool(draw.tool === t ? null : t);
              onClose();
            }}
            className={`${btn} ${draw.tool === t ? 'bg-teal text-ink hover:bg-teal-hover' : idle}`}
          >
            {t === 'pen' ? 'Pen' : 'Eraser'}
          </button>
        ))}
        <button
          type="button"
          aria-disabled={!draw.canUndo || undefined}
          title={draw.canUndo ? 'Remove your last stroke' : 'You have nothing drawn on this map.'}
          onClick={() => draw.canUndo && draw.onUndo()}
          className={`${btn} ${idle} ${draw.canUndo ? '' : disabledLook}`}
        >
          Undo
        </button>
      </div>
      <div className={row} role="group" aria-label="Pen color">
        {DRAW_COLORS.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-label={c.label}
            title={c.label}
            aria-pressed={draw.color === c.value}
            onClick={() => draw.onColor(c.value)}
            className={`h-11 w-11 rounded border border-line-strong md:h-9 md:w-9 ${focus} aria-pressed:ring-2 aria-pressed:ring-teal`}
            style={{ background: c.value }}
          />
        ))}
      </div>
      <div className={row} role="group" aria-label="Pen width">
        {DRAW_WIDTHS.map((w) => (
          <button key={w.label} type="button" aria-pressed={draw.width === w.value} onClick={() => draw.onWidth(w.value)} className={`${btn} ${draw.width === w.value ? picked : plain}`}>
            {w.label}
          </button>
        ))}
      </div>
      {isDm && (
        <button
          type="button"
          role="switch"
          aria-checked={draw.onlyMe}
          title="New strokes are seen only by you, and look faded. Strokes already drawn do not change."
          onClick={() => draw.onOnlyMe(!draw.onlyMe)}
          className={`${btn} border ${draw.onlyMe ? 'border-ember/60 text-ember' : 'border-line text-mist'} hover:bg-slate-hover`}
        >
          Only I see it: {draw.onlyMe ? 'On' : 'Off'}
        </button>
      )}
      {asking && !none ? (
        <div className={row} role="group" aria-label="Confirm clearing">
          <span className="px-1.5 text-aux text-ember">{isDm ? "Erase everyone's drawings?" : 'Erase all your drawings?'}</span>
          <button
            type="button"
            onClick={() => {
              setAsking(false);
              draw.onClear();
            }}
            className={`${btn} bg-ember text-ink hover:bg-ember-hover`}
          >
            Erase
          </button>
          <button type="button" autoFocus onClick={() => setAsking(false)} className={`${btn} border border-line-strong ${idle}`}>
            Cancel
          </button>
        </div>
      ) : (
        <button
          type="button"
          aria-disabled={none || undefined}
          title={none ? 'There is nothing to clear.' : isDm ? 'Erase every drawing on this map' : 'Erase every drawing you made on this map'}
          onClick={() => !none && setAsking(true)}
          className={`${btn} ${idle} ${none ? disabledLook : ''}`}
        >
          {isDm ? 'Clear all' : 'Clear mine'}
        </button>
      )}
    </>
  );
}

export function FogFlyout(p: {
  fogEnabled: boolean;
  fogSaving: boolean;
  fogMode: FogMode;
  fogTool: FogTool;
  gridCols: number;
  revealedCount: number;
  undoDepth: number;
  onFogMode: (mode: 'reveal' | 'hide') => void;
  onToggleBrush: () => void;
  onToggleCircle: () => void;
  onTogglePolygon: () => void;
  onToggleFog: () => void;
  onAskWhole: (kind: 'reveal' | 'hide') => void;
  onUndo: () => void;
  onClose: () => void;
}) {
  const undo = undoState(p.undoDepth);
  const fogTitle = p.fogEnabled
    ? 'Fog of war is on: players only see the cells you reveal. Select to turn it off.'
    : 'Fog of war is off: players see the whole map. Select to turn it on.';
  const mode = (kind: 'reveal' | 'hide') => {
    const on = p.fogMode === kind;
    return (
      <button
        type="button"
        onClick={() => {
          p.onFogMode(kind);
          p.onClose();
        }}
        aria-pressed={on}
        title={`${kind === 'reveal' ? 'Reveal an area to players' : 'Hide an area from players'}. Esc to stop.`}
        className={`${btn} ${on ? 'bg-ember text-ink hover:bg-ember-hover' : idle}`}
      >
        {kind === 'reveal' ? 'Reveal area' : 'Hide area'}
      </button>
    );
  };
  const whole = (kind: 'reveal' | 'hide') => {
    const reason = wholeMapReason(kind, p.gridCols, p.revealedCount);
    return (
      <button
        type="button"
        aria-disabled={reason ? true : undefined}
        title={reason ?? (kind === 'reveal' ? 'Reveal the whole map to players' : 'Hide the whole map from players')}
        onClick={() => {
          if (reason) return;
          p.onAskWhole(kind);
        }}
        className={`${btn} ${idle} ${reason ? disabledLook : ''}`}
      >
        {kind === 'reveal' ? 'Reveal all' : 'Hide all'}
      </button>
    );
  };
  const tool = (on: boolean) => (on ? 'bg-slate-hover text-bone ring-1 ring-inset ring-line-strong' : 'text-mist hover:bg-slate-hover');
  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={p.fogEnabled}
        aria-busy={p.fogSaving || undefined}
        disabled={p.fogSaving}
        onClick={p.onToggleFog}
        title={fogTitle}
        className={`${btn} border disabled:cursor-wait disabled:opacity-60 ${
          p.fogEnabled ? 'border-ember/60 text-ember hover:bg-slate-hover' : 'border-line text-mist hover:bg-slate-hover'
        }`}
      >
        Fog: {p.fogEnabled ? 'On' : 'Off'}
      </button>
      <div className={row}>
        {mode('reveal')}
        {mode('hide')}
      </div>
      <div className={row}>
        <button
          type="button"
          onClick={p.onToggleBrush}
          aria-pressed={p.fogTool === 'brush'}
          title="Paint cell by cell instead of dragging a rectangle"
          className={`${btn} ${tool(p.fogTool === 'brush')}`}
        >
          Brush
        </button>
        <button
          type="button"
          onClick={p.onToggleCircle}
          aria-pressed={p.fogTool === 'circle'}
          title="Drag from the center outwards to reveal or hide a round area"
          className={`${btn} ${tool(p.fogTool === 'circle')}`}
        >
          Circle
        </button>
        <button
          type="button"
          onClick={p.onTogglePolygon}
          aria-pressed={p.fogTool === 'polygon'}
          title="Click corner by corner around the area. Click the first corner or press Enter to finish."
          className={`${btn} ${tool(p.fogTool === 'polygon')}`}
        >
          Polygon
        </button>
      </div>
      <div className={row}>
        {whole('reveal')}
        {whole('hide')}
        <button
          type="button"
          aria-label={undo.label}
          aria-disabled={undo.disabled || undefined}
          title={undo.title}
          onClick={() => {
            if (!undo.disabled) p.onUndo();
          }}
          className={`${btn} ${idle} ${undo.disabled ? disabledLook : ''}`}
        >
          Undo
        </button>
      </div>
    </>
  );
}

export function VisionFlyout({
  vision,
  onOpenVisionSettings,
  onClose,
}: {
  vision: VisionToolbarProps | null;
  onOpenVisionSettings?: (() => void) | null;
  onClose: () => void;
}) {
  if (!vision) {
    return (
      <>
        <button
          type="button"
          aria-disabled
          onClick={() => {
            onOpenVisionSettings?.();
            onClose();
          }}
          title={LIGHTS_NEED_DYNAMIC}
          className={`${btn} ${idle} ${disabledLook}`}
        >
          Lights
        </button>
        <p className="max-w-64 px-1.5 text-aux text-mist" data-testid="lights-need-dynamic">
          {LIGHTS_NEED_DYNAMIC}
        </p>
      </>
    );
  }
  const v = vision;
  const preview = previewState(v.preview.selectedLabel);
  const previewDisabled = !v.preview.active && preview.disabled;
  const countTitle = visionCountTitle(v.summary.unlinkedPlayerTokens);
  return (
    <>
      <div className="flex items-center gap-1">
        <label htmlFor="vision-view-as" className="pl-1.5 text-aux text-mist">
          View as
        </label>
        <select
          id="vision-view-as"
          title="See the map as one player sees it. Esc to go back."
          value={v.viewAs.value ?? ''}
          onChange={(e) => v.viewAs.onChange(e.target.value || null)}
          className={`${compactSelectClasses} min-h-11 w-auto min-w-24 md:min-h-10 ${v.viewAs.value ? 'border-ember text-ember' : ''}`}
        >
          <option value="">DM</option>
          {v.viewAs.options.map((o) => (
            <option key={o.userId} value={o.userId}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <div className={row}>
        <button
          type="button"
          onClick={() => {
            v.preview.onToggle();
            onClose();
          }}
          aria-pressed={v.preview.active}
          aria-disabled={previewDisabled || undefined}
          title={v.preview.active ? 'Stop the preview (Esc)' : preview.title}
          className={`${btn} ${v.preview.active ? 'bg-ember text-ink hover:bg-ember-hover' : idle} ${previewDisabled ? disabledLook : ''}`}
        >
          Preview vision
        </button>
        <button
          type="button"
          onClick={() => v.showLighting.onChange(!v.showLighting.value)}
          aria-pressed={v.showLighting.value}
          title="Show the light levels over the map. Only you see this."
          className={`${btn} ${v.showLighting.value ? 'bg-ember text-ink hover:bg-ember-hover' : idle}`}
        >
          Show lighting
        </button>
        <button
          type="button"
          onClick={() => {
            v.lights.onToggle();
            onClose();
          }}
          aria-pressed={v.lights.open}
          title={lightsButtonTitle(true, v.lights.open)}
          className={`${btn} ${v.lights.open ? 'bg-ember text-ink hover:bg-ember-hover' : idle}`}
        >
          Lights
        </button>
      </div>
      <span title={countTitle ?? undefined} className={`px-1.5 text-aux ${countTitle ? 'text-ember' : 'text-mist'}`}>
        {visionCountText(v.summary.withVision)}
      </span>
    </>
  );
}
