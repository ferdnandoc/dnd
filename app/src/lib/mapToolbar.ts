/**
 * Words and state rules for the map toolbar. Kept pure so the wording (what players will see)
 * and the mode rules can be tested without a browser.
 */

export type FogMode = 'reveal' | 'hide' | null;
export type FogTool = 'area' | 'brush';

export type ToolHint = {
  text: string;
  /** ember: changes what players see (fog); teal: a neutral tool or the primary flow; mist: status. */
  tone: 'ember' | 'teal' | 'mist';
  /** True while a tool is waiting for the pointer, so the hint row offers a "Stop" button. */
  active: boolean;
};

export const CALIBRATE_HINT = 'Drag across 3 by 3 squares of the map. Esc to stop.';

/** The single line under the toolbar. The first matching state wins; the row keeps its height in all of them. */
export function toolHint(s: {
  placementMessage?: string | null;
  calibrating: boolean;
  fogMode: FogMode;
  fogTool: FogTool;
  fogEnabled: boolean;
}): ToolHint {
  if (s.placementMessage) return { text: s.placementMessage, tone: 'teal', active: false };
  if (s.calibrating) return { text: CALIBRATE_HINT, tone: 'teal', active: true };
  if (s.fogMode) {
    const verb = s.fogMode === 'reveal' ? 'reveal' : 'hide';
    const effect = s.fogMode === 'reveal' ? 'to players' : 'from players';
    const how = s.fogTool === 'area' ? 'Drag over the map to' : 'Paint over the map to';
    const target = s.fogTool === 'area' ? 'an area' : 'cells';
    const base = `${how} ${verb} ${target} ${effect}. Esc to stop.`;
    return {
      text: s.fogEnabled ? base : `Fog is off. ${base}`,
      tone: 'ember',
      active: true,
    };
  }
  return s.fogEnabled
    ? { text: 'Fog is on: players only see the cells you reveal.', tone: 'mist', active: false }
    : { text: 'Fog is off: players see the whole map.', tone: 'mist', active: false };
}

/** Label and reason for the undo button. The title is also its accessible description. */
export function undoState(depth: number): { disabled: boolean; label: string; title: string } {
  if (depth <= 0) {
    return { disabled: true, label: 'Undo fog change', title: 'Nothing to undo yet. Your fog changes can be undone here.' };
  }
  return {
    disabled: false,
    label: 'Undo fog change',
    title: depth === 1 ? 'Undo the last fog change' : `Undo the last fog change (${depth} available)`,
  };
}

/** Why "Reveal all" / "Hide all" cannot be used right now, or null when they can. */
export function wholeMapReason(kind: 'reveal' | 'hide', cols: number, revealedCount: number): string | null {
  if (cols <= 0) return 'The map is still loading.';
  if (kind === 'hide' && revealedCount === 0) return 'Nothing is revealed yet.';
  return null;
}

/** Question asked before changing what every player sees at once. */
export function confirmQuestion(kind: 'reveal' | 'hide'): string {
  return kind === 'reveal' ? 'Reveal the whole map to players?' : 'Hide the whole map from players?';
}
