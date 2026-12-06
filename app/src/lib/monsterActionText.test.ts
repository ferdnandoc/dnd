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
  it('stays other for text without an attack', () => {
    expect(parseMonsterAction({ name: 'Nimble Escape', desc: 'The goblin takes the Disengage or Hide action.' })?.parsed).toEqual({ kind: 'other' });
  });
});
