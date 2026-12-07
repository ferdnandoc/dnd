import { describe, expect, it } from 'vitest';
import { areaCastInput, castRoute, planCast } from './castPlan';

const base = { slotLevel: 3, hasSpellAttack: true, saveDc: 15, currentConcentration: null as string | null };

describe('planCast', () => {
  it('rolls the attack, then the damage scaled by slot', () => {
    const p = planCast({ ...base, spell: { name: 'Scorching Ray', level: 2, concentration: false }, cfg: { attack: true, damage_dice: '2d6', per_slot_dice: '1d6' } });
    expect(p.steps).toEqual(['attack', 'damage']);
    expect(p.damageDice).toBe('3d6');
    expect(p.concentration).toBeNull();
  });
  it('a save spell rolls damage only and states the DC', () => {
    const p = planCast({ ...base, spell: { name: 'Fireball', level: 3, concentration: false }, cfg: { save: 'dex', damage_dice: '8d6', damage_type: 'fire' } });
    expect(p.steps).toEqual(['damage']);
    expect(p.saveLine).toBe('DEX save DC 15, fire');
  });
  it('skips the attack when the sheet has no spellcasting', () => {
    const p = planCast({ ...base, hasSpellAttack: false, spell: { name: 'X', level: 1, concentration: false }, cfg: { attack: true } });
    expect(p.steps).toEqual([]);
  });
  it('starts concentration and reports the spell it ends', () => {
    const p = planCast({ ...base, currentConcentration: 'Bless', spell: { name: 'Haste', level: 3, concentration: true }, cfg: {} });
    expect(p.concentration).toEqual({ spell: 'Haste', replaces: 'Bless' });
    const same = planCast({ ...base, currentConcentration: 'haste', spell: { name: 'Haste', level: 3, concentration: true }, cfg: {} });
    expect(same.concentration?.replaces).toBeNull();
  });
  it('rolls healing with the modifier and the slot scale', () => {
    const p = planCast({
      ...base, slotLevel: 2, spellModifier: 3,
      spell: { name: 'Cure Wounds', level: 1, concentration: false },
      cfg: { heal_dice: '2d8', heal_add_modifier: true, heal_per_slot: '2d8' },
    });
    expect(p.steps).toEqual(['heal']);
    expect(p.heal).toEqual({ dice: '4d8+3', temp: false, targets: 1 });
  });
  it('marks temporary hit points and ignores a broken heal config', () => {
    const t = planCast({ ...base, slotLevel: 1, spell: { name: 'False Life', level: 1, concentration: false }, cfg: { heal_dice: '2d4+4', heal_temp: true } });
    expect(t.heal?.temp).toBe(true);
    const bad = planCast({ ...base, spell: { name: 'X', level: 1, concentration: false }, cfg: { heal_dice: 'oops' } });
    expect(bad.heal).toBeNull();
    expect(bad.steps).toEqual([]);
  });
  it('ignores a broken roll config', () => {
    const p = planCast({ ...base, spell: { name: 'X', level: 1, concentration: false }, cfg: { damage_dice: 'banana' } });
    expect(p.damageDice).toBeNull();
  });
});

describe('planCast cantrip scaling', () => {
  const base = { spell: { name: 'Fire Bolt', level: 0, concentration: false }, slotLevel: 0, hasSpellAttack: true, saveDc: null, currentConcentration: null };
  const cfg = { attack: true, damage_dice: '1d10', damage_type: 'fire', cantrip_scale: true };
  it('scales by character level and stays base without it', () => {
    expect(planCast({ ...base, cfg, characterLevel: 5 }).damageDice).toBe('2d10');
    expect(planCast({ ...base, cfg, characterLevel: 17 }).damageDice).toBe('4d10');
    expect(planCast({ ...base, cfg }).damageDice).toBe('1d10');
  });
});

describe('castRoute', () => {
  const b = { kind: 'save' as const, area: false, projectiles: false };
  it('keeps the old path for one target', () => {
    expect(castRoute({ ...b, targetIds: ['a'] })).toEqual({ route: 'each' });
  });
  it('uses the shared roll for an area, even with one target', () => {
    expect(castRoute({ ...b, area: true, targetIds: ['a'] })).toEqual({ route: 'cast', targetIds: ['a'] });
  });
  it('uses the shared roll for several targets and drops repeats', () => {
    expect(castRoute({ ...b, targetIds: ['a', 'b', 'a'] })).toEqual({ route: 'cast', targetIds: ['a', 'b'] });
    expect(castRoute({ ...b, kind: 'auto', targetIds: ['a', 'b'] })).toMatchObject({ route: 'cast' });
  });
  it('attack rolls and projectiles stay per target', () => {
    expect(castRoute({ ...b, kind: 'attack', area: true, targetIds: ['a', 'b'] })).toEqual({ route: 'each' });
    expect(castRoute({ ...b, projectiles: true, targetIds: ['a', 'b'] })).toEqual({ route: 'each' });
  });
  it('an empty list has nothing to cast', () => {
    expect(castRoute({ ...b, area: true, targetIds: [] })).toEqual({ route: 'each' });
  });
});

describe('areaCastInput', () => {
  const base = {
    casterId: 'caster',
    targetIds: ['a', 'b'],
    label: 'Fireball',
    saveAbility: 'dex',
    saveDc: 15,
    halfOnSave: true,
    damage: [{ type: 'fire', dice: '8d6', bonus: 0 }],
    slotLevel: 3,
    condition: null as string | null,
    conditionRounds: null as number | null,
    secret: false,
  };
  it('sends one shared save cast for every target', () => {
    const input = areaCastInput(base);
    expect(input).toEqual({
      casterId: 'caster',
      targetIds: ['a', 'b'],
      label: 'Fireball',
      kind: 'save',
      saveAbility: 'dex',
      saveDc: 15,
      halfOnSave: true,
      damage: [{ type: 'fire', dice: '8d6', bonus: 0 }],
      slotLevel: 3,
      condition: null,
      conditionRounds: null,
      secret: false,
    });
  });
  it('keeps the condition and defaults its rounds to 10', () => {
    expect(areaCastInput({ ...base, condition: 'prone', conditionRounds: null }).conditionRounds).toBe(10);
    expect(areaCastInput({ ...base, condition: 'prone', conditionRounds: 3 }).conditionRounds).toBe(3);
  });
  it('drops the rounds without a condition', () => {
    expect(areaCastInput({ ...base, condition: null, conditionRounds: 3 }).conditionRounds).toBeNull();
  });
  it('copies the target list', () => {
    const ids = ['a', 'b'];
    const input = areaCastInput({ ...base, targetIds: ids });
    ids.push('c');
    expect(input.targetIds).toEqual(['a', 'b']);
  });
});
