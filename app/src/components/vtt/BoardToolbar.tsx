'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  confirmQuestion,
  undoState,
  wholeMapReason,
  type FogMode,
  type FogTool,
  previewState,
  lightsButtonTitle,
  LIGHTS_NEED_DYNAMIC,
  visionCountText,
  visionCountTitle,
  type ToolHint,
} from '@/lib/mapToolbar';
import { compactSelectClasses } from '@/components/ui/styles';
import { HelpButton } from '@/components/ui/HelpToggle';
import { TEMPLATE_LABEL, TEMPLATE_SHAPES, type TemplateShape } from '@/lib/measure';

/**
 * Board chrome: three labelled groups (Grid, Fog of war, Zoom) in one stable block, then one
 * reserved line for the hint of the active mode. Nothing here changes height when a mode turns
 * on (the line is always there), so the map never jumps. Below md the game master groups
 * collapse behind "Map tools"; zoom and the hint line stay visible.
 *
 * Colors: ember is the game master's fog (modes, the fog switch), teal is the neutral active
 * state (grid calibration) and the live dot.
 */

const focus =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal';
const btn = `inline-flex min-h-11 items-center justify-center rounded px-2.5 text-aux font-semibold transition-colors md:min-h-10 ${focus}`;
const idle = 'text-bone hover:bg-slate-hover';
const disabledLook = 'cursor-not-allowed opacity-50';

function Group({ label, children, showLabel = true }: { label: string; children: ReactNode; showLabel?: boolean }) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full flex-wrap items-center gap-1 panel-bar p-1">
      {showLabel && (
        <span className="px-1.5 text-aux text-mist" aria-hidden>
          {label}
        </span>
      )}
      {children}
    </div>
  );
}

export type VisionToolbarProps = {
  viewAs: { options: { userId: string; label: string }[]; value: string | null; onChange: (id: string | null) => void };
  preview: { active: boolean; selectedLabel: string | null; onToggle: () => void };
  showLighting: { value: boolean; onChange: (v: boolean) => void };
  summary: { withVision: number; unlinkedPlayerTokens: number };
  lights: { open: boolean; onToggle: () => void };
};

export type BoardToolbarProps = {
  isDm: boolean;
  isLive: boolean;
  fogEnabled: boolean;
  fogSaving: boolean;
  calibrating: boolean;
  fogMode: FogMode;
  fogTool: FogTool;
  gridCols: number;
  revealedCount: number;
  undoDepth: number;
  hint: ToolHint;
  /** Only for the game master on a Dynamic map. */
  vision?: VisionToolbarProps | null;
  /** Manual map: the Vision group still shows (disabled Lights and how to turn Dynamic on). */
  onOpenVisionSettings?: (() => void) | null;
  zoom: { canOut: boolean; canIn: boolean; onOut: () => void; onIn: () => void; onFit: () => void };
  onToggleCalibrate: () => void;
  onFogMode: (mode: 'reveal' | 'hide') => void;
  onToggleBrush: () => void;
  onToggleCircle: () => void;
  onToggleFog: () => void;
  onWholeMap: (kind: 'reveal' | 'hide') => void;
  onUndo: () => void;
  onStop: () => void;
  /** Ruler and area templates; open to every player. */
  /** Who is on this map right now (presence). */
  online?: { userId: string; name: string; color: string }[];
  measure?: { mode: 'ruler' | 'ping' | TemplateShape | null; size: number; onMode: (m: 'ruler' | 'ping' | TemplateShape | null) => void; onSize: (n: number) => void } | null;
};

export function BoardToolbar(p: BoardToolbarProps) {
  const [open, setOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [confirm, setConfirm] = useState<'reveal' | 'hide' | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const revealAllRef = useRef<HTMLButtonElement>(null);
  const hideAllRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (confirm) cancelRef.current?.focus();
  }, [confirm]);

  // A tool started from the collapsed panel hands the screen back to the map.
  const startTool = (fn: () => void) => () => {
    setConfirm(null);
    fn();
    setOpen(false);
  };
  const plain = (fn: () => void) => () => {
    setConfirm(null);
    fn();
  };
  const closeConfirm = () => {
    const kind = confirm;
    setConfirm(null);
    (kind === 'reveal' ? revealAllRef : hideAllRef).current?.focus();
  };

  const undo = undoState(p.undoDepth);
  const revealReason = wholeMapReason('reveal', p.gridCols, p.revealedCount);
  const hideReason = wholeMapReason('hide', p.gridCols, p.revealedCount);
  const fogTitle = p.fogEnabled
    ? 'Fog of war is on: players only see the cells you reveal. Select to turn it off.'
    : 'Fog of war is off: players see the whole map. Select to turn it on.';

  const v = p.vision ?? null;
  const preview = previewState(v?.preview.selectedLabel ?? null);
  const previewDisabled = !!v && !v.preview.active && preview.disabled;
  const countTitle = v ? visionCountTitle(v.summary.unlinkedPlayerTokens) : null;

  const mode = (kind: 'reveal' | 'hide') => {
    const on = p.fogMode === kind;
    return (
      <button
        type="button"
        onClick={startTool(() => p.onFogMode(kind))}
        aria-pressed={on}
        title={`${kind === 'reveal' ? 'Reveal an area to players' : 'Hide an area from players'}. Esc to stop.`}
        className={`${btn} ${on ? 'bg-ember text-ink hover:bg-ember-hover' : idle}`}
      >
        {kind === 'reveal' ? 'Reveal area' : 'Hide area'}
      </button>
    );
  };

  const whole = (kind: 'reveal' | 'hide') => {
    const reason = kind === 'reveal' ? revealReason : hideReason;
    return (
      <button
        type="button"
        ref={kind === 'reveal' ? revealAllRef : hideAllRef}
        aria-disabled={reason ? true : undefined}
        title={reason ?? (kind === 'reveal' ? 'Reveal the whole map to players' : 'Hide the whole map from players')}
        onClick={() => {
          if (reason) return;
          setConfirm(kind);
        }}
        className={`${btn} ${idle} ${reason ? disabledLook : ''}`}
      >
        {kind === 'reveal' ? 'Reveal all' : 'Hide all'}
      </button>
    );
  };

  return (
    <div className="flex shrink-0 flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 px-1 text-aux text-mist">
          <span className={`h-2 w-2 rounded-full ${p.isLive ? 'bg-teal' : 'bg-line-strong'}`} aria-hidden />
          {p.isLive ? 'Live' : 'Connecting...'}
        </div>

        {p.isDm && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="map-tools"
            className={`${btn} border border-line bg-slate md:hidden ${idle}`}
          >
            Map tools
          </button>
        )}

        {p.isDm && (
          <div id="map-tools" className={`${open ? 'flex' : 'hidden'} w-full flex-wrap items-center gap-2 md:flex md:w-auto`}>
            <Group label="Grid">
              <button
                type="button"
                onClick={startTool(p.onToggleCalibrate)}
                aria-pressed={p.calibrating}
                title="Calibrate grid: drag across 3 by 3 squares of the map. Esc to stop."
                className={`${btn} ${p.calibrating ? 'bg-teal text-ink hover:bg-teal-hover' : idle}`}
              >
                Calibrate grid
              </button>
            </Group>

            <Group label="Fog of war">
              <button
                type="button"
                role="switch"
                aria-checked={p.fogEnabled}
                aria-busy={p.fogSaving || undefined}
                disabled={p.fogSaving}
                onClick={plain(p.onToggleFog)}
                title={fogTitle}
                className={`${btn} border disabled:cursor-wait disabled:opacity-60 ${
                  p.fogEnabled ? 'border-ember/60 text-ember hover:bg-slate-hover' : 'border-line text-mist hover:bg-slate-hover'
                }`}
              >
                Fog: {p.fogEnabled ? 'On' : 'Off'}
              </button>
              {mode('reveal')}
              {mode('hide')}
              <button
                type="button"
                onClick={plain(p.onToggleBrush)}
                aria-pressed={p.fogTool === 'brush'}
                title="Paint cell by cell instead of dragging a rectangle"
                className={`${btn} ${p.fogTool === 'brush' ? 'bg-slate-hover text-bone ring-1 ring-inset ring-line-strong' : 'text-mist hover:bg-slate-hover'}`}
              >
                Brush
              </button>
              <button
                type="button"
                onClick={plain(p.onToggleCircle)}
                aria-pressed={p.fogTool === 'circle'}
                title="Drag from the center outwards to reveal or hide a round area"
                className={`${btn} ${p.fogTool === 'circle' ? 'bg-slate-hover text-bone ring-1 ring-inset ring-line-strong' : 'text-mist hover:bg-slate-hover'}`}
              >
                Circle
              </button>
              {whole('reveal')}
              {whole('hide')}
              <button
                type="button"
                aria-label={undo.label}
                aria-disabled={undo.disabled || undefined}
                title={undo.title}
                onClick={plain(() => {
                  if (!undo.disabled) p.onUndo();
                })}
                className={`${btn} ${idle} ${undo.disabled ? disabledLook : ''}`}
              >
                Undo
              </button>
            </Group>
            {v && (
              <Group label="Vision">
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
                <button
                  type="button"
                  onClick={startTool(v.preview.onToggle)}
                  aria-pressed={v.preview.active}
                  aria-disabled={previewDisabled || undefined}
                  title={v.preview.active ? 'Stop the preview (Esc)' : preview.title}
                  className={`${btn} ${v.preview.active ? 'bg-ember text-ink hover:bg-ember-hover' : idle} ${previewDisabled ? disabledLook : ''}`}
                >
                  Preview vision
                </button>
                <button
                  type="button"
                  onClick={plain(() => v.showLighting.onChange(!v.showLighting.value))}
                  aria-pressed={v.showLighting.value}
                  title="Show the light levels over the map. Only you see this."
                  className={`${btn} ${v.showLighting.value ? 'bg-ember text-ink hover:bg-ember-hover' : idle}`}
                >
                  Show lighting
                </button>
                <button
                  type="button"
                  onClick={startTool(v.lights.onToggle)}
                  aria-pressed={v.lights.open}
                  title={lightsButtonTitle(true, v.lights.open)}
                  className={`${btn} ${v.lights.open ? 'bg-ember text-ink hover:bg-ember-hover' : idle}`}
                >
                  Lights
                </button>
                <span
                  title={countTitle ?? undefined}
                  className={`px-1.5 text-aux ${countTitle ? 'text-ember' : 'text-mist'}`}
                >
                  {visionCountText(v.summary.withVision)}
                </span>
              </Group>
            )}
            {!v && p.onOpenVisionSettings && (
              <Group label="Vision">
                <button
                  type="button"
                  aria-disabled
                  onClick={startTool(p.onOpenVisionSettings)}
                  title={LIGHTS_NEED_DYNAMIC}
                  className={`${btn} ${idle} ${disabledLook}`}
                >
                  Lights
                </button>
                <span className="px-1.5 text-aux text-mist" data-testid="lights-need-dynamic">
                  {LIGHTS_NEED_DYNAMIC}
                </span>
              </Group>
            )}
          </div>
        )}

        {p.online && p.online.length > 0 && (
          <ul className="flex items-center gap-1" aria-label="Online now" data-testid="online-list">
            {p.online.map((u) => (
              <li key={u.userId} title={u.name} className="flex h-7 w-7 items-center justify-center rounded-full text-aux font-semibold text-ink" style={{ background: u.color }}>
                {u.name.slice(0, 1).toUpperCase()}
              </li>
            ))}
          </ul>
        )}

        {p.measure && (
          <Group label="Measure">
            {(['ruler', 'ping', ...TEMPLATE_SHAPES] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={p.measure!.mode === m}
                onClick={() => p.measure!.onMode(p.measure!.mode === m ? null : m)}
                title={m === 'ruler' ? 'Ruler: drag to measure (5-10-5 diagonals). Esc to stop.' : m === 'ping' ? 'Ping: click the map to point everyone at a spot. Esc to stop.' : `${TEMPLATE_LABEL[m]} template: drag from the origin. Esc to stop.`}
                className={`${btn} ${p.measure!.mode === m ? 'bg-teal text-ink hover:bg-teal-hover' : idle}`}
              >
                {m === 'ruler' ? 'Ruler' : m === 'ping' ? 'Ping' : TEMPLATE_LABEL[m]}
              </button>
            ))}
            {p.measure.mode && p.measure.mode !== 'ruler' && p.measure.mode !== 'ping' && (
              <label className="flex items-center gap-1 text-aux text-mist">
                Size
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={p.measure.size}
                  onChange={(e) => p.measure!.onSize(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
                  className="w-14 rounded-md border border-line bg-slate px-1 py-0.5 text-body"
                  aria-label="Template size in cells"
                />
              </label>
            )}
          </Group>
        )}

        <div className="ml-auto">
          <Group label="Zoom" showLabel={false}>
            <button
              type="button"
              onClick={p.zoom.onOut}
              disabled={!p.zoom.canOut}
              aria-label="Zoom out"
              title="Zoom out"
              className={`${btn} min-w-11 text-body ${idle} disabled:opacity-40`}
            >
              −
            </button>
            <button
              type="button"
              onClick={p.zoom.onIn}
              disabled={!p.zoom.canIn}
              aria-label="Zoom in"
              title="Zoom in"
              className={`${btn} min-w-11 text-body ${idle} disabled:opacity-40`}
            >
              +
            </button>
            <button type="button" onClick={p.zoom.onFit} aria-label="Fit map to view" title="Fit map to view" className={`${btn} ${idle}`}>
              Fit
            </button>
          </Group>
        </div>
      </div>

      {p.isDm && (
        <div
          className="flex min-h-11 items-center gap-2"
          onKeyDown={(e) => {
            if (e.key === 'Escape' && confirm) {
              e.preventDefault();
              closeConfirm();
            }
          }}
        >
          <p
            id="board-hint"
            aria-live="polite"
            title={confirm ? undefined : p.hint.text}
            className={`line-clamp-2 min-w-0 flex-1 text-aux ${
              confirm ? 'text-ember' : p.hint.tone === 'ember' ? 'text-ember' : p.hint.tone === 'teal' ? 'text-teal' : 'text-mist'
            }`}
          >
            {confirm ? confirmQuestion(confirm) : p.hint.active || helpOpen ? p.hint.text : ''}
          </p>
          {!confirm && !p.hint.active && (
            <HelpButton open={helpOpen} onToggle={() => setHelpOpen((o) => !o)} controls="board-hint" label="Help: fog" />
          )}
          {confirm ? (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const kind = confirm;
                  closeConfirm();
                  p.onWholeMap(kind);
                }}
                aria-label={confirm === 'reveal' ? 'Reveal the whole map' : 'Hide the whole map'}
                className={`${btn} bg-ember text-ink hover:bg-ember-hover`}
              >
                {confirm === 'reveal' ? 'Reveal' : 'Hide'}
              </button>
              <button ref={cancelRef} type="button" onClick={closeConfirm} className={`${btn} border border-line-strong ${idle}`}>
                Cancel
              </button>
            </div>
          ) : (
            p.hint.active && (
              <button
                type="button"
                onClick={p.onStop}
                title="Stop (Esc)"
                className={`${btn} shrink-0 border border-line-strong ${idle}`}
              >
                Stop
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}
