/**
 * Words and state rules for the map toolbar. Kept pure so the wording (what players will see)
 * and the mode rules can be tested without a browser.
 */

import type { DrawTool } from './mapDrawings';

export type FogMode = 'reveal' | 'hide' | null;
export type FogTool = 'area' | 'brush' | 'circle' | 'polygon';
/** Vision tools of the DM; lights and walls arrive in later phases. */
export type VisionTool = 'preview' | 'lights' | 'walls' | null;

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
  drawTool?: DrawTool;
  fogEnabled: boolean;
  visionTool?: VisionTool;
  previewLabel?: string | null;
  viewAsName?: string | null;
}): ToolHint {
  if (s.placementMessage) return { text: s.placementMessage, tone: 'teal', active: false };
  if (s.calibrating) return { text: CALIBRATE_HINT, tone: 'teal', active: true };
  if (s.drawTool) {
    const text = s.drawTool === 'pen' ? 'Drag to draw on the map. Esc to stop.' : 'Drag over a drawing to erase it. Esc to stop.';
    return { text, tone: 'teal', active: true };
  }
  if (s.fogMode) {
    const verb = s.fogMode === 'reveal' ? 'reveal' : 'hide';
    const effect = s.fogMode === 'reveal' ? 'to players' : 'from players';
    const how = s.fogTool === 'polygon' ? 'Click the corners of a shape to' : s.fogTool === 'brush' ? 'Paint over the map to' : s.fogTool === 'circle' ? 'Drag from the center outwards to' : 'Drag over the map to';
    const target = s.fogTool === 'brush' ? 'cells' : s.fogTool === 'circle' ? 'a circle' : s.fogTool === 'polygon' ? 'it' : 'an area';
    const base = `${how} ${verb} ${target} ${effect}. Esc to stop.`;
    return {
      text: s.fogEnabled ? base : `Fog is off. ${base}`,
      tone: 'ember',
      active: true,
    };
  }
  if (s.visionTool === 'preview') {
    return {
      text: s.previewLabel
        ? `Previewing what ${s.previewLabel} sees. Players do not see this. Esc to stop.`
        : 'Select a token to preview its vision.',
      tone: 'ember',
      active: true,
    };
  }
  if (s.viewAsName) {
    return {
      text: `Viewing the map as ${s.viewAsName}. Esc to go back to the DM view.`,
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

export function visionCountText(n: number): string {
  return n === 1 ? '1 token with vision' : `${n} tokens with vision`;
}

/** Tooltip of the counter when some player tokens have no sheet, else null. */
export function visionCountTitle(unlinked: number): string | null {
  if (unlinked <= 0) return null;
  return `${unlinked} player ${unlinked === 1 ? 'token has' : 'tokens have'} no character linked. They use normal vision.`;
}

export function previewState(selectedLabel: string | null): { disabled: boolean; title: string } {
  return selectedLabel
    ? { disabled: false, title: `Preview what ${selectedLabel} sees. Esc to stop.` }
    : { disabled: true, title: 'Select a token to preview its vision.' };
}

/** Shown in the Vision group of a Manual map, so the game master learns how to get lights. */
export const LIGHTS_NEED_DYNAMIC = 'Lights need Dynamic vision. Turn it on in Map settings, under Vision.';

export function lightsButtonTitle(dynamic: boolean, open: boolean): string {
  if (!dynamic) return LIGHTS_NEED_DYNAMIC;
  return open ? 'Close the lights panel' : 'Place torches, lanterns, daylight and magical darkness on the map';
}
