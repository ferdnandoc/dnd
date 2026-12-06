import { describe, expect, it } from 'vitest';
import {
  adventureDraftName,
  adventureDraftNotes,
  adventureTokenIds,
  duplicateDoneText,
  planAdventureDraft,
  sceneKeyOfMap,
} from './adventureDuplicate';

const objects = [
  { object_type: 'scene', source_key: 'cave', target_id: 'map1' },
  { object_type: 'scene', source_key: 'camp', target_id: 'map2' },
  { object_type: 'token', source_key: 'cave/goblin#0', target_id: 't1' },
  { object_type: 'token', source_key: 'cave/goblin#1', target_id: 't2' },
  { object_type: 'token', source_key: 'cave/boss#0', target_id: 't3' },
  { object_type: 'token', source_key: 'camp/goblin#0', target_id: 't4' },
  { object_type: 'pin', source_key: 'cave/goblin#0', target_id: 'p1' },
];

describe('adventureTokenIds', () => {
  it('matches token keys inside the scene of the map, one per position', () => {
    const scene = sceneKeyOfMap(objects, 'map1');
    expect(scene).toBe('cave');
    expect(adventureTokenIds(objects, scene, ['goblin'])).toEqual(['t1', 't2']);
    expect(adventureTokenIds(objects, scene, ['goblin', 'boss'])).toEqual(['t1', 't2', 't3']);
  });
  it('without a scene key accepts every scene, like the database function', () => {
    expect(adventureTokenIds(objects, null, ['goblin'])).toEqual(['t1', 't2', 't4']);
  });
  it('returns nothing for unknown keys', () => {
    expect(adventureTokenIds(objects, 'cave', ['ghost'])).toEqual([]);
    expect(sceneKeyOfMap(objects, 'nope')).toBeNull();
  });
});

describe('planAdventureDraft', () => {
  it('counts monsters, starts at the first token and skips non monsters', () => {
    const plan = planAdventureDraft([
      { monster_slug: 'goblin', grid_col: 4, grid_row: 5 },
      { monster_slug: null, grid_col: 1, grid_row: 1 },
      { monster_slug: 'goblin', grid_col: 6, grid_row: 5 },
      { monster_slug: 'boss', grid_col: 7, grid_row: 8 },
    ]);
    expect(plan?.counts).toEqual([
      { slug: 'goblin', quantity: 2 },
      { slug: 'boss', quantity: 1 },
    ]);
    expect(plan?.origin).toEqual({ col: 4, row: 5 });
  });
  it('is null without monsters', () => {
    expect(planAdventureDraft([{ monster_slug: null, grid_col: 0, grid_row: 0 }])).toBeNull();
    expect(planAdventureDraft([])).toBeNull();
  });
  it('limits to 50 monsters and counts the rest as skipped', () => {
    const many = Array.from({ length: 52 }, () => ({ monster_slug: 'rat', grid_col: 1, grid_row: 1 }));
    const plan = planAdventureDraft(many);
    expect(plan?.counts).toEqual([{ slug: 'rat', quantity: 50 }]);
    expect(plan?.skipped).toBe(2);
  });
});

describe('names, notes and messages', () => {
  it('uses the adventure name when free and adds (copy) when taken', () => {
    expect(adventureDraftName('Goblin Ambush', [])).toBe('Goblin Ambush');
    expect(adventureDraftName('Goblin Ambush', ['Goblin Ambush'])).toBe('Goblin Ambush (copy)');
    expect(adventureDraftName('Goblin Ambush', ['Goblin Ambush', 'Goblin Ambush (copy)'])).toBe('Goblin Ambush (copy 2)');
    expect(adventureDraftName('x'.repeat(100), []).length).toBe(80);
    expect(adventureDraftName('   ', [])).toBe('Encounter');
  });
  it('limits notes', () => {
    expect(adventureDraftNotes(null)).toBe('');
    expect(adventureDraftNotes('a'.repeat(6000)).length).toBe(5000);
  });
  it('says the original is unchanged', () => {
    expect(duplicateDoneText('A', 0)).toContain('original is unchanged');
    expect(duplicateDoneText('A', 1)).toContain('1 token was not copied');
  });
});
