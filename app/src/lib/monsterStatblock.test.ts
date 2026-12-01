import { describe, expect, it } from 'vitest';
import {
  abilityLine, critButtonText, critDice, damageButtonText, damageRollLabel, savesText, saveText, sensesText, skillsText, speedText,
} from './monsterStatblock';

describe('critDice', () => {
  it('doubles the dice, not the modifier', () => {
    expect(critDice('1d6+2')).toBe('2d6+2');
    expect(critDice('2d8+1d6')).toBe('4d8+2d6');
    expect(critDice('17d6')).toBe('34d6');
  });
  it('returns null when the doubled expression is not rollable', () => {
    expect(critDice('')).toBeNull();
    expect(critDice('60d6+60d6')).toBeNull();
  });
});

describe('button texts', () => {
  it('formats hit, conditional and crit parts', () => {
    expect(damageButtonText({ dice: '1d6+2', type: 'slashing', conditional: false })).toBe('Damage 1d6+2 slashing');
    expect(damageButtonText({ dice: '1d4', type: 'slashing', conditional: true })).toBe('+ Damage 1d4 slashing');
    expect(critButtonText({ dice: '1d6+2', type: 'slashing', conditional: false })).toBe('Crit 2d6+2 slashing');
  });
  it('labels rolls', () => {
    expect(damageRollLabel('Scimitar', 'slashing', false)).toBe('Scimitar damage (slashing)');
    expect(damageRollLabel('Scimitar', 'slashing', true)).toBe('Scimitar crit damage (slashing)');
  });
  it('formats saves', () => {
    expect(saveText('dex', 21, true)).toBe('DC 21 Dex save (half on success)');
    expect(saveText('wis', 12, false)).toBe('DC 12 Wis save');
  });
});

describe('header formatters', () => {
  it('formats speed, senses, saves, skills and abilities', () => {
    expect(speedText({ walk: 40, fly: 80, hover: true })).toBe('walk 40 ft., fly 80 ft.');
    expect(sensesText({ darkvision: 60, passive_perception: 9 })).toBe('darkvision 60 ft., passive Perception 9');
    expect(savesText({ wis: 7, dex: 6 })).toBe('Dex +6, Wis +7');
    expect(skillsText({ sleight_of_hand: 4, stealth: -1 })).toBe('Sleight of Hand +4, Stealth -1');
    expect(abilityLine(8)).toBe('8 (-1)');
    expect(abilityLine(null)).toBe('-');
    expect(speedText(null)).toBe('');
  });
});
