import { describe, expect, it } from 'vitest';
import type { MapRow, TokenRow } from './types';
import { NO_SENSES } from './senses';
import { computeLightGrid, computeVision, type VisionResult } from './vision';
import {
  footprintOf,
  lightSourcesFrom,
  lightsVisibleAsPlayer,
  observerOf,
  observersFor,
  targetsFrom,
  playerTokenView,
  tokensVisibleAsPlayer,
  viewAsOptions,
  visionSummary,
} from './visionInputs';

function tok(id: string, p: Partial<TokenRow> = {}): TokenRow {
  return {
    id,
    label: id,
    kind: 'monster',
    grid_col: 0,
    grid_row: 0,
    size_cells: 1,
    owner_user_id: null,
    visible_to_players: true,
    character_id: null,
    senses: {},
    light_bright_ft: 0,
    light_dim_ft: 0,
    invisible: false,
    ethereal: false,
    flying: false,
    ...p,
  } as unknown as TokenRow;
}
function map(p: Partial<MapRow> = {}): MapRow {
  return { fog_enabled: true, fog_revealed_cells: [[1, 1]], ...p } as unknown as MapRow;
}
function vision(p: Partial<VisionResult>): VisionResult {
  return {
    cols: 10,
    rows: 10,
    perception: new Uint8Array(100),
    visibleIds: new Set(),
    tint: new Map(),
    tremorIds: new Set(),
    ...p,
  };
}

describe('visionInputs', () => {
  it('footprintOf rounds the size up', () => {
    expect([0.5, 2, 3].map((s) => footprintOf({ grid_col: 0, grid_row: 0, size_cells: s }).size)).toEqual([1, 2, 3]);
  });

  it('observersFor keeps the owner tokens, reads senses and blindness', () => {
    const tokens = [
      tok('a', { owner_user_id: 'u1', senses: { darkvision: 60, passive_perception: 9 } }),
      tok('b', { owner_user_id: 'u1' }),
      tok('c', { owner_user_id: 'u2' }),
    ];
    const o = observersFor(tokens, 'u1', new Set(['b']));
    expect(o).toHaveLength(2);
    expect(o[0].senses.darkvision).toBe(60);
    expect(o.map((x) => x.blinded)).toEqual([false, true]);
  });

  it('tokensVisibleAsPlayer emulates the RLS', () => {
    const tokens = [
      tok('own', { owner_user_id: 'u1', grid_col: 5, grid_row: 5 }),
      tok('seen', { grid_col: 1, grid_row: 1 }),
      tok('far', { grid_col: 5, grid_row: 5 }),
      tok('hidden', { grid_col: 1, grid_row: 1, visible_to_players: false }),
    ];
    expect(tokensVisibleAsPlayer(map(), tokens, 'u1').map((t) => t.id)).toEqual(['own', 'seen']);
    expect(tokensVisibleAsPlayer(map({ fog_enabled: false }), tokens, 'u1').map((t) => t.id)).toEqual(['own', 'seen', 'far']);
  });

  it('playerTokenView without vision is all normal', () => {
    const tokens = [tok('own', { owner_user_id: 'u1' }), tok('seen', { grid_col: 1, grid_row: 1 })];
    expect(playerTokenView({ map: map(), tokens, viewerUserId: 'u1', vision: null, cols: 10, rows: 10 })).toEqual({
      own: 'normal',
      seen: 'normal',
    });
  });

  it('playerTokenView maps tint, allies and tremor', () => {
    const m = map({ fog_enabled: false });
    const tokens = [
      tok('own', { owner_user_id: 'u1' }),
      tok('gray'),
      tok('unseen'),
      tok('ally', { owner_user_id: 'u2' }),
      tok('shake'),
    ];
    const v = vision({ visibleIds: new Set(['gray']), tint: new Map([['gray', 1]]), tremorIds: new Set(['shake']) });
    expect(playerTokenView({ map: m, tokens, viewerUserId: 'u1', vision: v, cols: 10, rows: 10 })).toEqual({
      own: 'normal',
      gray: 'gray',
      ally: 'ally-unseen',
      shake: 'tremor',
    });
  });

  it('playerTokenView drops an enemy off the grid but keeps an ally', () => {
    const m = map({ fog_enabled: false });
    const tokens = [tok('enemy', { grid_col: 12, grid_row: 3 }), tok('ally', { owner_user_id: 'u2', grid_col: 11 })];
    const v = vision({ tremorIds: new Set(['enemy']) });
    expect(playerTokenView({ map: m, tokens, viewerUserId: 'u1', vision: v, cols: 10, rows: 10 })).toEqual({
      ally: 'ally-unseen',
    });
  });

  it('visionSummary counts owners and unlinked player tokens', () => {
    const tokens = [
      tok('a', { kind: 'player', owner_user_id: 'u1', character_id: 'c' }),
      tok('b', { kind: 'player', owner_user_id: 'u2' }),
      tok('m'),
      tok('n', { kind: 'npc', owner_user_id: 'u3' }),
    ];
    expect(visionSummary(tokens)).toEqual({ withVision: 3, unlinkedPlayerTokens: 1 });
  });

  it('viewAsOptions has one entry per owner', () => {
    const tokens = [tok('a', { owner_user_id: 'u1' }), tok('b', { owner_user_id: 'u1' })];
    expect(viewAsOptions(tokens, {})).toEqual([{ userId: 'u1', label: 'a' }]);
  });
});

const NO_SIGHT = { ...NO_SENSES };

function lightLevels(sources: ReturnType<typeof lightSourcesFrom>, cols = 30, rows = 30) {
  return computeLightGrid({ cols, rows, ambient: 'dark', sources });
}

describe('F2 lights and marks', () => {
  it('a token with a light becomes a source, with 0/0 it does not, marks are read', () => {
    const tokens = [
      tok('torch', { grid_col: 5, grid_row: 5, light_bright_ft: 20, light_dim_ft: 20 }),
      tok('off', { grid_col: 8, grid_row: 8 }),
      tok('ghost', { invisible: true, ethereal: true, flying: true }),
    ];
    const src = lightSourcesFrom(tokens, []);
    expect(src).toEqual([{ col: 5, row: 5, size: 1, kind: 'light', brightFt: 20, dimFt: 20 }]);
    expect(targetsFrom(tokens)[2]).toMatchObject({ invisible: true, ethereal: true, flying: true });
    expect(observerOf(tokens[2], false).flying).toBe(true);
  });

  it('map lights and token lights are merged, with the darkness kind kept', () => {
    const src = lightSourcesFrom(
      [tok('t', { light_bright_ft: 5 })],
      [{ col: 1, row: 2, kind: 'darkness', bright_ft: 15, dim_ft: 0 }],
    );
    expect(src.map((s) => s.kind)).toEqual(['darkness', 'light']);
  });

  it('a torch token lights its cell and the ring around it (bright to 4 squares, dim from 5 to 8)', () => {
    const grid = lightLevels(lightSourcesFrom([tok('t', { grid_col: 5, grid_row: 5, light_bright_ft: 20, light_dim_ft: 20 })], []));
    expect([9, 10, 13, 14].map((c) => grid.light[5 * 30 + c])).toEqual([2, 1, 1, 0]);
    const v = computeVision({
      grid,
      observers: [{ id: 'o', col: 20, row: 5, size: 1, senses: NO_SIGHT, blinded: false, flying: false }],
      targets: targetsFrom([tok('t', { grid_col: 5, grid_row: 5 })]),
    });
    expect(v.visibleIds.has('t')).toBe(true); // a lit creature is seen from far away
  });

  it('lantern 30/30 and daylight 60/60 reach 6 and 12 squares bright, 12 and 24 in all', () => {
    for (const [b, d, bright, all] of [[30, 30, 6, 12], [60, 60, 12, 24]] as const) {
      const g = lightLevels(lightSourcesFrom([], [{ col: 0, row: 0, kind: 'light', bright_ft: b, dim_ft: d }]), 40, 3);
      expect(g.light[bright]).toBe(2);
      expect(g.light[bright + 1]).toBe(1);
      expect(g.light[all]).toBe(1);
      expect(g.light[all + 1]).toBe(0);
    }
  });

  it('the same torch inside a map darkness is not seen without Truesight, seen with it', () => {
    const sources = lightSourcesFrom(
      [tok('t', { grid_col: 10, grid_row: 10, light_bright_ft: 20, light_dim_ft: 20 })],
      [{ col: 10, row: 10, kind: 'darkness', bright_ft: 15, dim_ft: 0 }],
    );
    const grid = lightLevels(sources);
    const base = { id: 'o', col: 5, row: 10, size: 1, blinded: false, flying: false };
    const targets = targetsFrom([tok('t', { grid_col: 10, grid_row: 10 })]);
    const plain = computeVision({ grid, observers: [{ ...base, senses: NO_SIGHT }], targets });
    const true30 = computeVision({ grid, observers: [{ ...base, senses: { ...NO_SIGHT, truesight: 30 } }], targets });
    expect(plain.visibleIds.has('t')).toBe(false);
    expect(true30.visibleIds.has('t')).toBe(true);
  });

  it('a blinded observer with a torch of their own perceives only their cell', () => {
    const me = tok('me', { owner_user_id: 'u1', grid_col: 5, grid_row: 5, light_bright_ft: 20, light_dim_ft: 20 });
    const grid = lightLevels(lightSourcesFrom([me], []));
    const v = computeVision({ grid, observers: observersFor([me], 'u1', new Set(['me'])), targets: [] });
    expect(Array.from(v.perception).filter((p) => p > 0)).toHaveLength(1);
  });

  it('daylight is the Bright ambient light: no source is needed and everything is seen', () => {
    const grid = computeLightGrid({ cols: 10, rows: 10, ambient: 'bright', sources: [] });
    const v = computeVision({
      grid,
      observers: [{ id: 'o', col: 0, row: 0, size: 1, senses: NO_SIGHT, blinded: false, flying: false }],
      targets: targetsFrom([tok('t', { grid_col: 9, grid_row: 9 })]),
    });
    expect(v.visibleIds.has('t')).toBe(true);
  });

  it('R7 a hidden monster with a torch lights nothing for a player, but does for the DM preview', () => {
    const boss = tok('boss', { grid_col: 20, grid_row: 20, visible_to_players: false, light_bright_ft: 30, light_dim_ft: 30 });
    expect(lightSourcesFrom([boss], [], { forPlayer: true, viewerUserId: 'u1' })).toEqual([]);
    expect(lightSourcesFrom([boss], [])).toHaveLength(1);
    const own = tok('own', { owner_user_id: 'u1', visible_to_players: false, light_bright_ft: 20, light_dim_ft: 0 });
    expect(lightSourcesFrom([own], [], { forPlayer: true, viewerUserId: 'u1' })).toHaveLength(1);
    expect(lightSourcesFrom([own], [], { forPlayer: true, viewerUserId: 'u2' })).toEqual([]);
  });

  it('R8 an invisible token in full light stays out of the player view', () => {
    const tokens = [tok('own', { owner_user_id: 'u1' }), tok('ghost', { grid_col: 1, grid_row: 1, invisible: true })];
    const grid = computeLightGrid({ cols: 10, rows: 10, ambient: 'bright', sources: [] });
    const v = computeVision({ grid, observers: observersFor(tokens, 'u1', new Set()), targets: targetsFrom(tokens) });
    expect(playerTokenView({ map: map({ fog_enabled: false }), tokens, viewerUserId: 'u1', vision: v, cols: 10, rows: 10 })).toEqual({ own: 'normal' });
  });
});

describe('lightsVisibleAsPlayer (mirrors the map_lights policy)', () => {
  const L = (col: number, row: number, kind: 'light' | 'darkness', bright_ft: number, dim_ft: number) => ({ col, row, kind, bright_ft, dim_ft });
  const m = map({ fog_revealed_cells: [[10, 10]] });
  it('keeps the lights that reach a revealed cell and drops the others', () => {
    const near = L(11, 10, 'light', 20, 20);
    const far = L(30, 30, 'light', 20, 20);
    const edge = L(14, 10, 'light', 10, 10); // 4 squares away, reach 4 only with bright plus dim
    const tooFar = L(18, 10, 'light', 10, 10);
    const dark3 = L(10, 13, 'darkness', 15, 0);
    const dark4 = L(10, 14, 'darkness', 15, 0);
    expect(lightsVisibleAsPlayer(m, [near, far, edge, tooFar, dark3, dark4])).toEqual([near, edge, dark3]);
  });
  it('rounds the reach up, like the database (23 ft is 5 squares)', () => {
    const l = L(15, 10, 'light', 12, 11);
    expect(lightsVisibleAsPlayer(m, [l])).toEqual([l]);
    expect(lightsVisibleAsPlayer(m, [L(16, 10, 'light', 12, 11)])).toEqual([]);
  });
  it('shows every light when the fog is off, none when nothing is revealed', () => {
    const l = [L(1, 1, 'light', 5, 5)];
    expect(lightsVisibleAsPlayer(map({ fog_enabled: false }), l)).toEqual(l);
    expect(lightsVisibleAsPlayer(map({ fog_revealed_cells: [] }), l)).toEqual([]);
  });
});

describe('Roll20 regressions', () => {
  it('R6 a hidden monster never reaches a player view, in light or revealed fog', () => {
    const tokens = [tok('own', { owner_user_id: 'u1' }), tok('boss', { grid_col: 1, grid_row: 1, visible_to_players: false })];
    const v = vision({ visibleIds: new Set(['boss']), tint: new Map([['boss', 3]]) });
    expect(tokensVisibleAsPlayer(map(), tokens, 'u1').map((t) => t.id)).toEqual(['own']);
    expect(playerTokenView({ map: map(), tokens, viewerUserId: 'u1', vision: v, cols: 10, rows: 10 })).toEqual({ own: 'normal' });
  });
});
