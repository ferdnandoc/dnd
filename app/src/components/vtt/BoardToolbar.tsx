'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { confirmQuestion, type FogMode, type FogTool, type ToolHint } from '@/lib/mapToolbar';
import { HelpButton } from '@/components/ui/HelpToggle';
import type { TemplateShape } from '@/lib/measure';
import { ToolRail } from './ToolRail';
import type { DrawControls } from './useDrawTool';
import { btn, idle } from './RailFlyouts';

/**
 * Board chrome. A slim status row above the map (Live dot, who is online, the hint of the active
 * mode, the inline "reveal/hide all" confirmation) and the tool rail on the left edge of the map
 * (ToolRail). The status row keeps its height whatever the mode, so the map never jumps. The map
 * itself is passed as children and sits to the right of the rail.
 *
 * Colors: ember is the game master's fog (modes, the fog switch), teal is the neutral active
 * state (grid calibration) and the live dot.
 */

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
  /** Manual map: the Vision flyout still shows (disabled Lights and how to turn Dynamic on). */
  onOpenVisionSettings?: (() => void) | null;
  zoom: { canOut: boolean; canIn: boolean; onOut: () => void; onIn: () => void; onFit: () => void };
  onToggleCalibrate: () => void;
  onFogMode: (mode: 'reveal' | 'hide') => void;
  onToggleBrush: () => void;
  onToggleCircle: () => void;
  onTogglePolygon: () => void;
  onToggleFog: () => void;
  onWholeMap: (kind: 'reveal' | 'hide') => void;
  onUndo: () => void;
  onStop: () => void;
  /** Who is on this map right now (presence). */
  online?: { userId: string; name: string; color: string }[];
  /** Ruler and area templates; open to every player. */
  measure?: { mode: 'ruler' | 'ping' | TemplateShape | null; size: number; onMode: (m: 'ruler' | 'ping' | TemplateShape | null) => void; onSize: (n: number) => void } | null;
  /** Freehand drawing; open to every player. */
  draw: DrawControls;
  /** The map area (and anything shown above it), placed to the right of the rail. */
  children?: ReactNode;
};

export function BoardToolbar(p: BoardToolbarProps) {
  const [helpOpen, setHelpOpen] = useState(false);
  const [confirm, setConfirm] = useState<'reveal' | 'hide' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (confirm) cancelRef.current?.focus();
  }, [confirm]);

  // Any other tool change cancels a pending "all" confirmation, as picking another button used to.
  useEffect(() => {
    setConfirm(null);
  }, [p.fogMode, p.fogTool, p.calibrating, p.measure?.mode, p.fogEnabled]);

  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(() => setNote(null), 4000);
    return () => window.clearTimeout(t);
  }, [note]);

  const closeConfirm = () => {
    setConfirm(null);
    // Focus goes back to the Fog button of the rail, where the question was asked.
    document.querySelector<HTMLElement>('[data-rail-item="fog"]')?.focus();
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-2 lg:h-full">
      <div
        className={`flex items-center gap-2 ${p.isDm ? 'min-h-11' : ''}`}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && confirm) {
            e.preventDefault();
            closeConfirm();
          }
        }}
      >
        <div className="flex shrink-0 items-center gap-1.5 px-1 text-aux text-mist">
          <span className={`h-2 w-2 rounded-full ${p.isLive ? 'bg-teal' : 'bg-line-strong'}`} aria-hidden />
          {p.isLive ? 'Live' : 'Connecting...'}
        </div>

        {p.online && p.online.length > 0 && (
          <ul className="flex shrink-0 items-center gap-1" aria-label="Online now" data-testid="online-list">
            {p.online.map((u) => (
              <li key={u.userId} title={u.name} className="flex h-7 w-7 items-center justify-center rounded-full text-aux font-semibold text-ink" style={{ background: u.color }}>
                {u.name.slice(0, 1).toUpperCase()}
              </li>
            ))}
          </ul>
        )}

        {p.isDm && (
          <>
            <p
              id="board-hint"
              aria-live="polite"
              title={confirm ? undefined : p.hint.text}
              className={`line-clamp-2 min-w-0 flex-1 text-aux ${
                confirm || note ? 'text-ember' : p.hint.tone === 'ember' ? 'text-ember' : p.hint.tone === 'teal' ? 'text-teal' : 'text-mist'
              }`}
            >
              {confirm ? confirmQuestion(confirm) : note ? note : p.hint.active || p.hint.tone === 'teal' || helpOpen ? p.hint.text : ''}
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
                <button type="button" onClick={p.onStop} title="Stop (Esc)" className={`${btn} shrink-0 border border-line-strong ${idle}`}>
                  Stop
                </button>
              )
            )}
          </>
        )}
      </div>

      <ToolRail p={p} onAskWhole={setConfirm} onNote={setNote}>
        {p.children}
      </ToolRail>
    </div>
  );
}
