import { describe, expect, it } from 'vitest';
import { actionReachText, cleanActionText } from '@/lib/monsterActionText';
import { parseMonsterAction } from '@/lib/monsterActions';
import { monsterActionRange } from '@/lib/attackRules';

const GOBLIN_SCIMITAR =
  'm 4, reach 5 ft. {@h}5 (1d6 + 2) Slashing damage, plus 2 (1d4) Slashing damage if the attack roll had Advantage.';
const GOBLIN_BOW =
  'r 4, range 80/320 ft. {@h}5 (1d6 + 2) Piercing damage, plus 2 (1d4) Piercing damage if the attack roll had Advantage.';

describe('cleanActionText', () => {
  it('reads the compact melee line and the hit tag', () => {
    expect(cleanActionText(GOBLIN_SCIMITAR)).toBe(
      'Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Slashing damage, plus 2 (1d4) Slashing damage if the attack roll had Advantage.',
    );
  });
  it('reads ranged, melee-or-ranged and the old "to hit" forms', () => {
    expect(cleanActionText(GOBLIN_BOW)).toContain('Ranged Attack Roll: +4, range 80/320 ft.');
    expect(cleanActionText('m,r 5, reach 5 ft. or range 120 ft. {@h}7 (1d8 + 3) Bludgeoning damage.')).toContain(
      'Melee or Ranged Attack Roll: +5, reach 5 ft. or range 120 ft.',
    );
    expect(cleanActionText('mw 4 to hit, reach 5 ft., one target. {@h}4 (1d4 + 2) piercing damage.')).toBe(
      'Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 4 (1d4 + 2) piercing damage.',
    );
  });
  it('turns the other tags into words', () => {
    expect(cleanActionText('{@atk mw} {@hit 4} to hit. {@h}{@damage 1d6+2} fire, {@dice 1d4}. {@dc 13} {@recharge 5}')).toBe(
      'Melee Weapon Attack: +4 to hit. Hit: 1d6+2 fire, 1d4. DC 13 (Recharge 5-6)',
    );
    expect(cleanActionText('x {@creature goblin|MM|goblins} y {@unknown z}')).toBe('x goblins y z');
  });
  it('turns the compact save line into a save', () => {
    const t = cleanActionText('dex 12, each creature near. {@actSaveFail} 14 (4d6) Fire damage. {@actSaveSuccess} Half damage.');
    expect(t).toContain('Dexterity Saving Throw: DC 12');
    expect(t).toContain('Failure: 14 (4d6) Fire damage. Success: Half damage.');
  });
  it('reads the compact spell and combined attack lines', () => {
    expect(cleanActionText('ms 4, reach 5 ft. {@h}5 (1d6) cold damage.')).toContain('Melee Spell Attack Roll: +4, reach 5 ft.');
    expect(cleanActionText('ms 15 to hit, reach 5 ft., one creature. {@h}10 (3d6) cold damage.')).toContain(
      'Melee Spell Attack Roll: +15 to hit, reach 5 ft.',
    );
    expect(cleanActionText('rs 8 to hit, range 120 ft., one target. {@h}28 (8d6) force damage.')).toContain(
      'Ranged Spell Attack Roll: +8 to hit, range 120 ft.',
    );
    expect(cleanActionText('ms,rs 7 to hit, reach 15 ft. or range 120 ft., one target. {@h}14 (3d6 + 4) psychic damage.')).toContain(
      'Melee or Ranged Spell Attack Roll: +7 to hit, reach 15 ft. or range 120 ft.',
    );
    expect(cleanActionText('mw,rw 3 to hit, reach 5 ft. or range 20/60 ft., one target. {@h}4 (1d6 + 1) slashing damage.')).toContain(
      'Melee or Ranged Weapon Attack Roll: +3 to hit, reach 5 ft. or range 20/60 ft.',
    );
  });
  it('turns a compact save line into a save even without a Failure: branch', () => {
    const t = cleanActionText(
      'dex 20, each creature in a 30-foot Emanation. 1 39 (6d12) Force damage and the target has the Restrained condition.',
    );
    expect(t).toContain('Dexterity Saving Throw: DC 20');
    const mid = cleanActionText(
      'm 3, reach 5 ft. {@h}3 (1d4 + 1) Piercing damage. If the target is a creature, it is subjected to the following effect. con 11. 1 The target has the Restrained condition.',
    );
    expect(mid).toContain('Constitution Saving Throw: DC 11.');
  });
  it('leaves plain text alone and has no raw tags left', () => {
    const plain = 'Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Slashing damage.';
    expect(cleanActionText(plain)).toBe(plain);
    expect(cleanActionText(GOBLIN_BOW)).not.toMatch(/\{@/);
  });
});

describe('parseMonsterAction with the compact book format', () => {
  it('reads the scimitar: bonus, main damage, conditional extra', () => {
    const a = parseMonsterAction({ name: 'Scimitar', desc: GOBLIN_SCIMITAR });
    expect(a?.parsed).toEqual({
      kind: 'attack',
      toHit: 4,
      damage: [
        { dice: '1d6+2', type: 'slashing', conditional: false },
        { dice: '1d4', type: 'slashing', conditional: true },
      ],
      source: 'text',
    });
    expect(monsterActionRange(GOBLIN_SCIMITAR)).toBe('melee');
    expect(actionReachText(GOBLIN_SCIMITAR)).toBe('reach 5 ft');
  });
  it('reads the shortbow as ranged', () => {
    const a = parseMonsterAction({ name: 'Shortbow', desc: GOBLIN_BOW });
    expect(a?.parsed.kind).toBe('attack');
    expect(monsterActionRange(GOBLIN_BOW)).toBe('ranged');
    expect(actionReachText(GOBLIN_BOW)).toBe('range 80/320 ft');
  });
  it('reads the old "mw 4 to hit" form', () => {
    const a = parseMonsterAction({ name: 'Bite', desc: 'mw 4 to hit, reach 5 ft., one target. {@h}4 (1d4 + 2) piercing damage.' });
    expect(a?.parsed).toMatchObject({ kind: 'attack', toHit: 4, damage: [{ dice: '1d4+2', type: 'piercing' }] });
  });
  it('reads a compact save with half damage on success', () => {
    const a = parseMonsterAction({
      name: 'Burst',
      desc: 'dex 12, each creature in a 10-foot Emanation. {@actSaveFail} 14 (4d6) Fire damage. {@actSaveSuccess} Half damage.',
    });
    expect(a?.parsed).toMatchObject({ kind: 'save', ability: 'dex', dc: 12, halfOnSuccess: true, damage: [{ dice: '4d6', type: 'fire' }] });
  });
  it('reads the compact spell attacks and the combined weapon line', () => {
    const ms = parseMonsterAction({ name: 'Paralyzing Touch', desc: 'ms 15 to hit, reach 5 ft., one creature. {@h}10 (3d6) cold damage.' });
    expect(ms?.parsed).toMatchObject({ kind: 'attack', toHit: 15, damage: [{ dice: '3d6', type: 'cold' }] });
    expect(monsterActionRange('ms 15 to hit, reach 5 ft., one creature. {@h}10 (3d6) cold damage.')).toBe('melee');
    const rs = parseMonsterAction({ name: 'Arcane Bolt', desc: 'rs 8 to hit, range 120 ft., one target. {@h}28 (8d6) force damage.' });
    expect(rs?.parsed).toMatchObject({ kind: 'attack', toHit: 8, damage: [{ dice: '8d6', type: 'force' }] });
    expect(monsterActionRange('rs 8 to hit, range 120 ft., one target. {@h}28 (8d6) force damage.')).toBe('ranged');
    const msrs = parseMonsterAction({
      name: 'Psychic Rend',
      desc: 'ms,rs 7 to hit, reach 15 ft. or range 120 ft., one target. {@h}14 (3d6 + 4) psychic damage.',
    });
    expect(msrs?.parsed).toMatchObject({ kind: 'attack', toHit: 7, damage: [{ dice: '3d6+4', type: 'psychic' }] });
    const mwrw = parseMonsterAction({
      name: 'Handaxe',
      desc: 'mw,rw 3 to hit, reach 5 ft. or range 20/60 ft., one target. {@h}4 (1d6 + 1) slashing damage.',
    });
    expect(mwrw?.parsed).toMatchObject({ kind: 'attack', toHit: 3, damage: [{ dice: '1d6+1', type: 'slashing' }] });
  });
  it('reads a compact save without a Failure: branch', () => {
    const a = parseMonsterAction({
      name: 'Deathly Grasp',
      desc: 'dex 20, each creature in a 30-foot Emanation. 1 39 (6d12) Force damage and the target has the Restrained condition.',
    });
    expect(a?.parsed).toMatchObject({ kind: 'save', ability: 'dex', dc: 20, damage: [{ dice: '6d12', type: 'force' }] });
    const breath = parseMonsterAction({
      name: 'Paralyzing Breath',
      desc: 'con 20, each creature in a 60-foot Cone. 1 The target has the Incapacitated condition until the end of its next turn.',
    });
    expect(breath?.parsed).toMatchObject({ kind: 'save', ability: 'con', dc: 20, damage: [] });
  });
  it('stays other for text without an attack', () => {
    expect(parseMonsterAction({ name: 'Nimble Escape', desc: 'The goblin takes the Disengage or Hide action.' })?.parsed).toEqual({ kind: 'other' });
  });
});
