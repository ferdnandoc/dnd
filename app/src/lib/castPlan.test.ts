import { describe, expect, it } from 'vitest';
import { planCast } from './castPlan';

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
