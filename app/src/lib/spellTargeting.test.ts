import { describe, expect, it } from 'vitest';
import {
  clampConditionRounds,
  conditionLine,
  saveHeadline,
  saveOutcomeText,
  spellCardKind,
  spellDamageParts,
  suggestSaveOutcome,
} from './spellTargeting';

describe('spellCardKind', () => {
  it('prefers the attack roll, falls back to the save, else nothing', () => {
    expect(spellCardKind({ attack: true, save: 'dex' }, true)).toBe('attack');
    expect(spellCardKind({ attack: true, save: 'dex' }, false)).toBe('save');
    expect(spellCardKind({ save: 'wis' }, true)).toBe('save');
    expect(spellCardKind({ damage_dice: '1d8' }, true)).toBeNull();
  });
});

describe('spellDamageParts', () => {
  it('scales with the slot and lowercases the type', () => {
    const cfg = { damage_dice: '8d6', per_slot_dice: '1d6', damage_type: 'Fire' };
    expect(spellDamageParts(cfg, 3, 3)).toEqual([{ type: 'fire', dice: '8d6', bonus: 0 }]);
    expect(spellDamageParts(cfg, 3, 5)[0].dice).toBe('10d6');
  });
  it('is empty without damage or with a broken config', () => {
    expect(spellDamageParts({ save: 'wis' }, 1, 1)).toEqual([]);
    expect(spellDamageParts({ damage_dice: 'abc' }, 1, 1)).toEqual([]);
  });
});

describe('suggestSaveOutcome', () => {
  it('failure is full, success is half or nothing', () => {
    expect(suggestSaveOutcome(false, true)).toBe('full');
    expect(suggestSaveOutcome(false, false)).toBe('full');
    expect(suggestSaveOutcome(true, true)).toBe('half');
    expect(suggestSaveOutcome(true, false)).toBe('none');
    expect(suggestSaveOutcome(null, true)).toBe('full');
  });
});

describe('clampConditionRounds', () => {
  it('keeps 1 to 600 whole rounds', () => {
    expect(clampConditionRounds(0)).toBe(1);
    expect(clampConditionRounds(2.9)).toBe(2);
    expect(clampConditionRounds(9999)).toBe(600);
    expect(clampConditionRounds(Number.NaN)).toBe(10);
  });
});

describe('card texts', () => {
  const base = { save_ability: 'dex', save_dc: 14, save_success: null, save_natural: null };
  it('headline and pending line differ for the GM and the table', () => {
    expect(saveHeadline(base)).toBe('DC 14 DEX save');
    expect(saveOutcomeText(base, true)).toBe('Roll the target save below');
    expect(saveOutcomeText(base, false)).toBe('Waiting for the GM to roll the save');
  });
  it('shows only the d20 and the result, never a total', () => {
    expect(saveOutcomeText({ ...base, save_success: true, save_natural: 15 }, false)).toBe('Save succeeded (d20 15)');
    expect(saveOutcomeText({ ...base, save_success: false, save_natural: null }, false)).toBe('Save failed (automatic failure)');
  });
  it('describes the condition', () => {
    expect(conditionLine({ condition: null, condition_rounds: null, condition_applied_at: null })).toBeNull();
    expect(conditionLine({ condition: 'prone', condition_rounds: 1, condition_applied_at: null })).toBe('prone for 1 round if it takes effect');
    expect(conditionLine({ condition: 'poisoned', condition_rounds: 10, condition_applied_at: 'x' })).toBe('poisoned applied for 10 rounds');
  });
});

describe('spellDamageParts cantrip scaling', () => {
  it('passes the character level through', () => {
    const cfg = { attack: true, damage_dice: '1d10', damage_type: 'fire', cantrip_scale: true };
    expect(spellDamageParts(cfg, 0, 0, 11)[0].dice).toBe('3d10');
    expect(spellDamageParts(cfg, 0, 0)[0].dice).toBe('1d10');
  });
});
