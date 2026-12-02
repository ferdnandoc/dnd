import { describe, expect, it } from 'vitest';
import type { MapRow, TokenRow } from './types';
import type { VisionResult } from './vision';
import {
  footprintOf,
  observersFor,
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

describe('Roll20 regressions', () => {
  it('R6 a hidden monster never reaches a player view, in light or revealed fog', () => {
    const tokens = [tok('own', { owner_user_id: 'u1' }), tok('boss', { grid_col: 1, grid_row: 1, visible_to_players: false })];
    const v = vision({ visibleIds: new Set(['boss']), tint: new Map([['boss', 3]]) });
    expect(tokensVisibleAsPlayer(map(), tokens, 'u1').map((t) => t.id)).toEqual(['own']);
    expect(playerTokenView({ map: map(), tokens, viewerUserId: 'u1', vision: v, cols: 10, rows: 10 })).toEqual({ own: 'normal' });
  });
});
