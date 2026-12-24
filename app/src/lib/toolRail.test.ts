import { describe, expect, it } from 'vitest';
import {
  RAIL_COLLAPSED_KEY,
  nextRailIndex,
  railActive,
  railEntries,
  railTitle,
  readRailCollapsed,
  sectionTarget,
  writeRailCollapsed,
} from './toolRail';

const none = {
  calibrating: false,
  fogMode: null,
  measureMode: null,
  drawTool: null,
  previewActive: false,
  lightsOpen: false,
  viewAs: false,
  showLighting: false,
} as const;

function fake(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    m,
  };
}

describe('railEntries', () => {
  it('shows the game master fog and combat first among the primary tools', () => {
    const ids = railEntries({ isDm: true, hasVision: true, hasMeasure: true });
    expect(ids).toEqual(['select', 'fog', 'combat', 'measure', 'draw', 'vision', 'grid', 'walls', 'overlays']);
  });

  it('gives players only select, measure and draw', () => {
    expect(railEntries({ isDm: false, hasVision: true, hasMeasure: true })).toEqual(['select', 'measure', 'draw']);
  });

  it('drops measure when the board has none and vision when it has none', () => {
    expect(railEntries({ isDm: true, hasVision: false, hasMeasure: false })).toEqual([
      'select', 'fog', 'combat', 'draw', 'grid', 'walls', 'overlays',
    ]);
    expect(railEntries({ isDm: false, hasVision: false, hasMeasure: false })).toEqual(['select', 'draw']);
  });
});

describe('railActive', () => {
  it('marks select when nothing else is active', () => {
    expect(railActive(none).select).toBe(true);
  });

  it('marks the tool in use and clears select', () => {
    const a = railActive({ ...none, fogMode: 'reveal' });
    expect(a.fog).toBe(true);
    expect(a.select).toBe(false);
    expect(railActive({ ...none, calibrating: true }).grid).toBe(true);
    expect(railActive({ ...none, measureMode: 'cone' }).measure).toBe(true);
    const d = railActive({ ...none, drawTool: 'eraser' });
    expect(d.draw).toBe(true);
    expect(d.select).toBe(false);
  });

  it('marks vision for preview, lights, view as and lighting', () => {
    for (const k of ['previewActive', 'lightsOpen', 'viewAs', 'showLighting'] as const) {
      const a = railActive({ ...none, [k]: true });
      expect(a.vision).toBe(true);
      expect(a.select).toBe(false);
    }
  });
});

describe('railTitle', () => {
  it('mentions the shortcut when there is one', () => {
    expect(railTitle('select')).toContain('Esc');
  });
  it('never uses an em-dash', () => {
    for (const id of ['select', 'measure', 'draw', 'fog', 'vision', 'grid', 'walls', 'overlays', 'combat'] as const) {
      expect(railTitle(id)).not.toContain('—');
    }
  });
});

describe('sectionTarget', () => {
  it('maps rail entries to the side sections', () => {
    expect(sectionTarget('combat')).toEqual({ section: 'combat', controls: 'combat-body' });
    expect(sectionTarget('walls')).toEqual({ section: 'walls', controls: 'walls-body' });
    expect(sectionTarget('overlays')).toEqual({ section: 'overlays', controls: 'overlays-body' });
    expect(sectionTarget('fog')).toBeNull();
  });
});

describe('rail collapsed storage', () => {
  it('defaults to expanded and reads what was saved', () => {
    expect(readRailCollapsed(fake())).toBe(false);
    expect(readRailCollapsed(null)).toBe(false);
    expect(readRailCollapsed(fake({ [RAIL_COLLAPSED_KEY]: '1' }))).toBe(true);
    expect(readRailCollapsed(fake({ [RAIL_COLLAPSED_KEY]: '0' }))).toBe(false);
    expect(readRailCollapsed(fake({ [RAIL_COLLAPSED_KEY]: 'x' }))).toBe(false);
  });

  it('writes under dnd.rail.collapsed', () => {
    const s = fake();
    writeRailCollapsed(s, true);
    expect(s.m.get('dnd.rail.collapsed')).toBe('1');
    writeRailCollapsed(s, false);
    expect(s.m.get('dnd.rail.collapsed')).toBe('0');
    expect(() => writeRailCollapsed(null, true)).not.toThrow();
  });
});

describe('nextRailIndex', () => {
  it('moves and wraps with the arrow keys', () => {
    expect(nextRailIndex(0, 4, 'ArrowDown')).toBe(1);
    expect(nextRailIndex(3, 4, 'ArrowDown')).toBe(0);
    expect(nextRailIndex(0, 4, 'ArrowUp')).toBe(3);
    expect(nextRailIndex(2, 4, 'Home')).toBe(0);
    expect(nextRailIndex(1, 4, 'End')).toBe(3);
  });
  it('ignores other keys and empty rails', () => {
    expect(nextRailIndex(1, 4, 'a')).toBeNull();
    expect(nextRailIndex(0, 0, 'ArrowDown')).toBeNull();
  });
});
