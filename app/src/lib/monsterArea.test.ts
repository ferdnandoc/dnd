import { describe, expect, it } from 'vitest';
import { monsterAreaAction, monsterSpellSaveDc, parseActionArea } from './monsterArea';
import { parseMonsterAction } from './monsterActions';

describe('parseActionArea', () => {
  it('reads cones, lines and spheres', () => {
    expect(parseActionArea('Dexterity Saving Throw: DC 13, each creature in a 15-foot Cone.')).toEqual({ shape: 'cone', size_ft: 15 });
    expect(parseActionArea('each creature in a 60-foot-long, 5-foot-wide Line.')).toEqual({ shape: 'line', size_ft: 60 });
    expect(parseActionArea('each creature in a 20-foot-radius Sphere centered on a point')).toEqual({ shape: 'sphere', size_ft: 20 });
    expect(parseActionArea('in a 60-foot line that is 5 feet wide')).toEqual({ shape: 'line', size_ft: 60 });
    expect(parseActionArea('each creature in a 10-foot-radius, 40-foot-high Cylinder')).toEqual({ shape: 'cylinder', size_ft: 10 });
  });
  it('is null without an area', () => {
    expect(parseActionArea('The target must succeed on a DC 13 Wisdom saving throw.')).toBeNull();
  });
});

describe('monsterAreaAction', () => {
  it('builds a save with area from a breath weapon', () => {
    const a = parseMonsterAction({ name: 'Fire Breath', desc: 'Dexterity Saving Throw: DC 13, each creature in a 15-foot Cone. Failure: 14 (4d6) Fire damage. Success: Half damage.' });
    const r = a ? monsterAreaAction(a) : null;
    expect(r).toMatchObject({ name: 'Fire Breath', ability: 'dex', dc: 13, halfOnSuccess: true, area: { shape: 'cone', size_ft: 15 } });
    expect(r?.damage[0]).toMatchObject({ dice: '4d6', type: 'fire' });
  });
  it('is null for an attack or a save without area', () => {
    const a = parseMonsterAction({ name: 'Bite', desc: 'Melee Attack Roll: +5, reach 5 ft. Hit: 7 (1d8 + 3) Piercing damage.' });
    expect(a && monsterAreaAction(a)).toBeNull();
  });
});

describe('monsterSpellSaveDc', () => {
  it('finds the DC', () => {
    expect(monsterSpellSaveDc(['The mage casts spells (spell save DC 14, +6 to hit).'])).toBe(14);
    expect(monsterSpellSaveDc(['nothing'])).toBeNull();
  });
});
