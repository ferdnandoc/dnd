/**
 * Rules of the vertical tool rail beside the map: which entries a user sees, which one looks
 * active, titles, and the remembered collapsed state. Pure so it is testable without a browser.
 */
import type { StorageLike } from './collapsedSections';
import type { FogMode } from './mapToolbar';

export type RailId = 'select' | 'fog' | 'combat' | 'measure' | 'draw' | 'vision' | 'grid' | 'walls' | 'overlays';

/** action: acts at once. flyout: opens a submenu beside the rail. section: opens a side panel section. */
export type RailKind = 'action' | 'flyout' | 'section';

type Meta = { label: string; title: string; kind: RailKind; shortcut?: string };

const META: Record<RailId, Meta> = {
  select: { label: 'Select', title: 'Select and move tokens. Stops the active tool.', kind: 'action', shortcut: 'Esc' },
  fog: { label: 'Fog', title: 'Fog of war: reveal or hide areas of the map for players', kind: 'flyout' },
  combat: { label: 'Combat', title: 'Open the Combat section of the side panel', kind: 'section' },
  measure: { label: 'Measure', title: 'Ruler, ping and area templates', kind: 'flyout' },
  draw: { label: 'Draw', title: 'Draw on the map by hand, for everyone at the table', kind: 'flyout' },
  vision: { label: 'Vision', title: 'View as a player, preview vision and lights', kind: 'flyout' },
  grid: { label: 'Grid', title: 'Calibrate the grid: drag across 3 by 3 squares of the map', kind: 'action', shortcut: 'Esc to stop' },
  walls: { label: 'Walls', title: 'Open the Walls section of the side panel', kind: 'section' },
  overlays: { label: 'Overlays', title: 'Open the Overlays section of the side panel', kind: 'section' },
};

export function railMeta(id: RailId): Meta {
  return META[id];
}

/** Tooltip of a rail button, with its keyboard shortcut when it has one. */
export function railTitle(id: RailId): string {
  const m = META[id];
  return m.shortcut ? `${m.title} (${m.shortcut})` : m.title;
}

/** Entries in rail order. Fog and combat come first: they are the tools the game master keeps at hand. */
export function railEntries(o: { isDm: boolean; hasVision: boolean; hasMeasure: boolean }): RailId[] {
  const ids: RailId[] = ['select'];
  if (o.isDm) ids.push('fog', 'combat');
  if (o.hasMeasure) ids.push('measure');
  ids.push('draw');
  if (o.isDm) {
    if (o.hasVision) ids.push('vision');
    ids.push('grid', 'walls', 'overlays');
  }
  return ids;
}

export type RailState = {
  calibrating: boolean;
  fogMode: FogMode;
  measureMode: string | null;
  drawTool: string | null;
  previewActive: boolean;
  lightsOpen: boolean;
  viewAs: boolean;
  showLighting: boolean;
};

/** Which entries look pressed. Select is the default: on while no mode is active. */
export function railActive(s: RailState): Record<RailId, boolean> {
  const fog = s.fogMode !== null;
  const measure = s.measureMode !== null;
  const draw = s.drawTool !== null;
  const vision = s.previewActive || s.lightsOpen || s.viewAs || s.showLighting;
  return {
    select: !(s.calibrating || fog || measure || draw || vision),
    fog,
    combat: false,
    measure,
    draw,
    vision,
    grid: s.calibrating,
    walls: false,
    overlays: false,
  };
}

/** Side panel section a rail entry opens, with the id of the section body. */
export function sectionTarget(id: RailId): { section: string; controls: string } | null {
  if (id === 'combat' || id === 'walls' || id === 'overlays') return { section: id, controls: `${id}-body` };
  return null;
}

export const RAIL_COLLAPSED_KEY = 'dnd.rail.collapsed';

export function readRailCollapsed(storage: StorageLike | null): boolean {
  return readRaw(storage) ?? false;
}

function readRaw(storage: StorageLike | null): boolean | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(RAIL_COLLAPSED_KEY);
    if (raw === '1') return true;
    if (raw === '0') return false;
  } catch {
    // blocked storage: default
  }
  return null;
}

export function writeRailCollapsed(storage: StorageLike | null, collapsed: boolean): void {
  if (!storage) return;
  try {
    storage.setItem(RAIL_COLLAPSED_KEY, collapsed ? '1' : '0');
  } catch {
    // not remembered
  }
}

/** Arrow-key movement in the rail: Up/Down wrap, Home/End jump. Null for any other key. */
export function nextRailIndex(index: number, count: number, key: string): number | null {
  if (count <= 0) return null;
  if (key === 'ArrowDown') return (index + 1) % count;
  if (key === 'ArrowUp') return (index - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}
