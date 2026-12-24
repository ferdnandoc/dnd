import { describe, expect, it } from 'vitest';
import { sheetMismatches, type CheckedCard, type SheetValues } from './sheetCheck';

const sheet: SheetValues = {
  attacks: [{ key: 'a', name: 'Longsword', toHit: 5, damageDice: '1d8', damageBonus: 3, damageType: 'slashing', range: 'melee' }],
  critMin: 20,
  spellAttack: 6,
  spellSaveDc: 14,
  exhaustion: 0,
};
const card: CheckedCard = {
  kind: 'attack',
  label: 'Longsword',
  attack_total: 17,
  natural_roll: 12,
  crit: false,
  save_dc: null,
  range_kind: 'melee',
  damage: [{ expression: '1d8+3' }],
};

describe('sheetMismatches', () => {
  it('says nothing when the card matches the sheet', () => {
    expect(sheetMismatches(card, sheet)).toEqual([]);
    expect(sheetMismatches({ ...card, crit: true, damage: [{ expression: '2d8+3' }] }, sheet)).toEqual([]);
    expect(sheetMismatches({ ...card, attack_total: 15 }, { ...sheet, exhaustion: 1 })).toEqual([]);
    expect(sheetMismatches({ ...card, label: 'Fire Bolt', attack_total: 18 }, sheet)).toEqual([]);
  });

  it('names the to hit, damage, critical and save DC that differ', () => {
    expect(sheetMismatches({ ...card, attack_total: 27, damage: [{ expression: '10d8+3' }] }, sheet)).toEqual([
      'To hit +15, the sheet says +5.',
      'Damage 10d8+3, the sheet says 1d8+3.',
    ]);
    expect(sheetMismatches({ ...card, label: 'Fire Bolt', attack_total: 30 }, sheet)).toEqual(['To hit +18 is not a bonus of this sheet.']);
    expect(sheetMismatches({ ...card, crit: true, range_kind: 'ranged', damage: [] }, sheet)).toEqual([
      'Critical hit on a 12, the sheet crits from 20.',
    ]);
    expect(sheetMismatches({ ...card, kind: 'save', save_dc: 22 }, sheet)).toEqual(['Save DC 22, the sheet says 14.']);
  });
});
