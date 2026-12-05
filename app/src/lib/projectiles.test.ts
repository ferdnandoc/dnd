import { describe, expect, it } from 'vitest';
import { assignProjectileTargets, planProjectiles, projectileCount, projectileDice, tallyTargets } from './projectiles';
import { suggestProjectiles, validateProjectileConfig } from './projectileConfig';
import { parseRollConfig, validateRollConfig, type RollConfig } from './spells';
import { planCast } from './castPlan';
import { spellCardKind, spellDamageParts } from './spellTargeting';

const missile: RollConfig = { damage_dice: '1d4+1', damage_type: 'force', projectiles: { count: 3, per_slot: 1, hit: 'auto' } };
const ray: RollConfig = { attack: true, damage_dice: '2d6', damage_type: 'fire', projectiles: { count: 3, per_slot: 1, hit: 'attack' } };
const blast: RollConfig = { attack: true, damage_dice: '1d10', damage_type: 'force', projectiles: { count: 1, char_levels: [5, 11, 17], hit: 'attack' } };

describe('projectileCount', () => {
  it('scales by slot', () => {
    expect(projectileCount(missile, 1, 1)).toBe(3);
    expect(projectileCount(missile, 1, 3)).toBe(5);
    expect(projectileCount(ray, 2, 4)).toBe(5);
  });
  it('scales by character level and ignores a missing level', () => {
    expect(projectileCount(blast, 0, 0)).toBe(1);
    expect(projectileCount(blast, 0, 0, 4)).toBe(1);
    expect(projectileCount(blast, 0, 0, 5)).toBe(2);
    expect(projectileCount(blast, 0, 0, 11)).toBe(3);
    expect(projectileCount(blast, 0, 0, 20)).toBe(4);
  });
  it('is 0 without projectiles or with a broken config', () => {
    expect(projectileCount({}, 1, 1)).toBe(0);
    expect(projectileCount({ projectiles: { count: 0, hit: 'auto' } }, 1, 1)).toBe(0);
  });
});

describe('plan and dice', () => {
  it('each projectile rolls the same dice, slots add projectiles not dice', () => {
    expect(planProjectiles(missile, 1, 3)).toEqual({ count: 5, hit: 'auto', dice: '1d4+1', damageType: 'force' });
    expect(projectileDice({ ...ray, projectiles: { ...ray.projectiles!, dice: '3d6' } })).toBe('3d6');
  });
  it('null for a broken config', () => {
    expect(planProjectiles({ ...missile, damage_dice: 'x' }, 1, 1)).toBeNull();
  });
  it('assigns targets with a fallback', () => {
    expect(assignProjectileTargets(3, ['b', 'zz'], ['a', 'b'], 'a')).toEqual(['b', 'a', 'a']);
    expect(assignProjectileTargets(2, [], ['a'], null)).toEqual([]);
    expect(tallyTargets(['a', 'b', 'a'])).toEqual([{ id: 'a', darts: 2 }, { id: 'b', darts: 1 }]);
  });
});

describe('validation', () => {
  it('accepts the three patterns', () => {
    for (const c of [missile, ray, blast]) expect(validateRollConfig(c)).toBeNull();
  });
  it('refuses bad shapes', () => {
    expect(validateProjectileConfig({ count: 13, hit: 'auto' })).not.toBeNull();
    expect(validateProjectileConfig({ count: 1, hit: 'auto', char_levels: [11, 5] })).not.toBeNull();
    expect(validateProjectileConfig({ count: 1, hit: 'auto', per_slot: 9 })).not.toBeNull();
    expect(validateProjectileConfig({ count: 1, hit: 'auto', dice: 'banana' })).not.toBeNull();
    expect(validateRollConfig({ ...missile, save: 'dex' })).not.toBeNull();
    expect(validateRollConfig({ projectiles: { count: 3, hit: 'auto' } })).not.toBeNull();
  });
  it('round trips through parseRollConfig', () => {
    expect(parseRollConfig(JSON.parse(JSON.stringify(blast)))).toEqual(blast);
    expect(parseRollConfig({ projectiles: { count: 'x' } })).toEqual({});
  });
});

describe('suggestProjectiles', () => {
  it('reads the three patterns from the text', () => {
    expect(
      suggestProjectiles(
        'You create three glowing darts of magical force. Each dart strikes a creature of your choice that you can see within range. A dart deals 1d4 + 1 Force damage to its target.',
        'The spell creates one more dart for each spell slot level above 1.',
      ),
    ).toEqual({ count: 3, hit: 'auto', per_slot: 1 });
    expect(
      suggestProjectiles(
        'You hurl three fiery rays. Make a ranged spell attack for each ray. On a hit, the target takes 2d6 Fire damage.',
        'You create one additional ray for each spell slot level above 2.',
      ),
    ).toEqual({ count: 3, hit: 'attack', per_slot: 1 });
    expect(
      suggestProjectiles(
        'Make a ranged spell attack against one creature. On a hit, the target takes 1d10 Force damage.',
        'The spell creates two beams at level 5, three beams at level 11, and four beams at level 17. Make a separate attack roll for each beam.',
      ),
    ).toEqual({ count: 1, hit: 'attack', char_levels: [5, 11, 17] });
  });
  it('ignores single-target spells', () => {
    expect(suggestProjectiles('Make a ranged spell attack. The target takes 1d10 fire damage.', '')).toBeNull();
  });
});

describe('wiring', () => {
  it('card kind and damage parts', () => {
    expect(spellCardKind(missile, true)).toBe('auto');
    expect(spellCardKind(ray, true)).toBe('attack');
    expect(spellCardKind(ray, false)).toBeNull();
    expect(spellDamageParts(missile, 1, 4)).toEqual([{ type: 'force', dice: '1d4+1', bonus: 0 }]);
  });
  it('planCast rolls once per projectile', () => {
    const base = { slotLevel: 3, hasSpellAttack: true, saveDc: 15, currentConcentration: null };
    const p = planCast({ ...base, spell: { name: 'Scorching Ray', level: 2, concentration: false }, cfg: ray });
    expect(p.steps).toEqual(['attack', 'damage', 'attack', 'damage', 'attack', 'damage', 'attack', 'damage']);
    expect(p.damageDice).toBe('2d6');
    const m = planCast({ ...base, slotLevel: 1, spell: { name: 'Magic Missile', level: 1, concentration: false }, cfg: missile });
    expect(m.steps).toEqual(['damage', 'damage', 'damage']);
    const b = planCast({ ...base, slotLevel: 0, casterLevel: 11, spell: { name: 'Eldritch Blast', level: 0, concentration: false }, cfg: blast });
    expect(b.steps.filter((s) => s === 'attack')).toHaveLength(3);
  });
});
