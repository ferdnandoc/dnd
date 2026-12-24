import { describe, expect, it } from 'vitest';
import { MAX_FOG_UNDO, popFogHistory, pushFogHistory, type FogSnapshot } from './fogHistory';
import {
  confirmQuestion,
  LIGHTS_NEED_DYNAMIC,
  lightsButtonTitle,
  previewState,
  toolHint,
  undoState,
  visionCountText,
  visionCountTitle,
  wholeMapReason,
} from './mapToolbar';

const base = { calibrating: false, fogMode: null, fogTool: 'area', fogEnabled: true } as const;

describe('fog history', () => {
  it('pops the newest snapshot first and keeps the rest', () => {
    let h: FogSnapshot[] = [];
    h = pushFogHistory(h, [[0, 0]]);
    h = pushFogHistory(h, [[0, 0], [1, 0]]);
    const a = popFogHistory(h)!;
    expect(a.snapshot).toEqual([[0, 0], [1, 0]]);
    const b = popFogHistory(a.rest)!;
    expect(b.snapshot).toEqual([[0, 0]]);
    expect(popFogHistory(b.rest)).toBeNull();
  });

  it('drops the oldest snapshot past the limit', () => {
    let h: FogSnapshot[] = [];
    for (let i = 0; i < MAX_FOG_UNDO + 3; i++) h = pushFogHistory(h, [[i, 0]]);
    expect(h).toHaveLength(MAX_FOG_UNDO);
    expect(h[0]).toEqual([[3, 0]]);
    expect(h[h.length - 1]).toEqual([[MAX_FOG_UNDO + 2, 0]]);
  });

  it('does not mutate the stack it is given', () => {
    const h: FogSnapshot[] = [[[1, 1]]];
    pushFogHistory(h, [[2, 2]]);
    popFogHistory(h);
    expect(h).toHaveLength(1);
  });
});

describe('toolHint', () => {
  it('says the effect on players for each fog mode and tool', () => {
    expect(toolHint({ ...base, fogMode: 'reveal' }).text).toBe('Drag over the map to reveal an area to players. Esc to stop.');
    expect(toolHint({ ...base, fogMode: 'hide' }).text).toBe('Drag over the map to hide an area from players. Esc to stop.');
    expect(toolHint({ ...base, fogMode: 'reveal', fogTool: 'brush' }).text).toBe('Paint over the map to reveal cells to players. Esc to stop.');
    expect(toolHint({ ...base, fogMode: 'hide', fogTool: 'polygon' }).text).toBe('Click the corners of a shape to hide it from players. Esc to stop.');
  });

  it('marks fog modes ember and active, calibration teal and active', () => {
    expect(toolHint({ ...base, fogMode: 'hide' })).toMatchObject({ tone: 'ember', active: true });
    expect(toolHint({ ...base, calibrating: true })).toMatchObject({ tone: 'teal', active: true, text: expect.stringContaining('3 by 3') });
  });

  it('warns that players see everything when fog is off, in a mode and at rest', () => {
    expect(toolHint({ ...base, fogEnabled: false })).toMatchObject({ text: 'Fog is off: players see the whole map.', active: false });
    expect(toolHint({ ...base, fogEnabled: false, fogMode: 'hide' }).text).toMatch(/^Fog is off\./);
  });

  it('lets a placement message win and is not a stoppable mode', () => {
    expect(toolHint({ ...base, fogMode: 'reveal', placementMessage: 'Click a cell.' })).toEqual({ text: 'Click a cell.', tone: 'teal', active: false });
  });

  it('says how to stop drawing and erasing', () => {
    expect(toolHint({ ...base, drawTool: 'pen' })).toMatchObject({ tone: 'teal', active: true, text: expect.stringContaining('draw') });
    expect(toolHint({ ...base, drawTool: 'eraser' }).text).toContain('erase');
  });

  it('is never empty', () => {
    expect(toolHint(base).text.length).toBeGreaterThan(0);
  });
});

describe('undoState and whole map rules', () => {
  it('disables undo with a reason when there is nothing to undo', () => {
    expect(undoState(0)).toMatchObject({ disabled: true, label: 'Undo fog change' });
    expect(undoState(0).title).toMatch(/Nothing to undo/);
    expect(undoState(1)).toMatchObject({ disabled: false, title: 'Undo the last fog change' });
    expect(undoState(4).title).toContain('4 available');
  });

  it('explains why Reveal all and Hide all are unavailable', () => {
    expect(wholeMapReason('reveal', 0, 0)).toMatch(/loading/);
    expect(wholeMapReason('reveal', 20, 0)).toBeNull();
    expect(wholeMapReason('hide', 20, 0)).toMatch(/Nothing is revealed/);
    expect(wholeMapReason('hide', 20, 5)).toBeNull();
  });

  it('asks the same question shape for both', () => {
    expect(confirmQuestion('reveal')).toBe('Reveal the whole map to players?');
    expect(confirmQuestion('hide')).toBe('Hide the whole map from players?');
  });
});

describe('vision hints', () => {
  it('preview and view as come after the fog modes', () => {
    expect(toolHint({ ...base, visionTool: 'preview', previewLabel: 'Goblin' })).toEqual({
      text: 'Previewing what Goblin sees. Players do not see this. Esc to stop.',
      tone: 'ember',
      active: true,
    });
    expect(toolHint({ ...base, visionTool: 'preview', previewLabel: null }).text).toBe('Select a token to preview its vision.');
    expect(toolHint({ ...base, viewAsName: 'Ana' }).text).toBe('Viewing the map as Ana. Esc to go back to the DM view.');
    expect(toolHint({ ...base, fogMode: 'reveal', viewAsName: 'Ana' }).text).toContain('reveal');
    expect(toolHint({ ...base, calibrating: true, visionTool: 'preview' }).tone).toBe('teal');
    expect(toolHint(base).text).toBe('Fog is on: players only see the cells you reveal.');
  });

  it('counter text and title', () => {
    expect(visionCountText(1)).toBe('1 token with vision');
    expect(visionCountText(3)).toBe('3 tokens with vision');
    expect(visionCountTitle(0)).toBeNull();
    expect(visionCountTitle(2)).toBe('2 player tokens have no character linked. They use normal vision.');
    expect(visionCountTitle(1)).toBe('1 player token has no character linked. They use normal vision.');
  });

  it('preview needs a selected token', () => {
    expect(previewState(null).disabled).toBe(true);
    expect(previewState('Goblin').disabled).toBe(false);
  });
});

describe('lights button', () => {
  it('explains how to turn Dynamic vision on when the map is Manual', () => {
    expect(lightsButtonTitle(false, false)).toBe(LIGHTS_NEED_DYNAMIC);
    expect(LIGHTS_NEED_DYNAMIC).toContain('Dynamic');
    expect(LIGHTS_NEED_DYNAMIC).toContain('Map settings');
  });
  it('describes the panel on a Dynamic map', () => {
    expect(lightsButtonTitle(true, false)).toMatch(/torches/);
    expect(lightsButtonTitle(true, true)).toBe('Close the lights panel');
  });
});
