import { describe, expect, it } from 'vitest';
import {
  ACTIVE_ENCOUNTER_MESSAGE,
  NO_MAP_MESSAGE,
  START_FAILED_MESSAGE,
  parseStartedEncounterId,
  planRolledHp,
  startErrorMessage,
} from './preparedStart';

describe('parseStartedEncounterId', () => {
  it('reads the first row or a bare object', () => {
    expect(parseStartedEncounterId([{ out_encounter_id: 'e1' }])).toBe('e1');
    expect(parseStartedEncounterId({ out_encounter_id: 'e1' })).toBe('e1');
  });
  it('rejects empty or malformed data', () => {
    expect(parseStartedEncounterId([])).toBeNull();
    expect(parseStartedEncounterId(null)).toBeNull();
    expect(parseStartedEncounterId([{ out_encounter_id: '' }])).toBeNull();
    expect(parseStartedEncounterId([{ out_encounter_id: 5 }])).toBeNull();
  });
});

describe('startErrorMessage', () => {
  it('maps the known refusals', () => {
    expect(startErrorMessage({ message: 'map already has an active encounter' })).toBe(ACTIVE_ENCOUNTER_MESSAGE);
    expect(ACTIVE_ENCOUNTER_MESSAGE).toBe('This map already has an active encounter. End it first.');
    expect(startErrorMessage({ message: 'prepared encounter has no map' })).toBe(NO_MAP_MESSAGE);
  });
  it('hides database text otherwise', () => {
    expect(startErrorMessage({ message: 'not the campaign dm' })).toBe(START_FAILED_MESSAGE);
    expect(startErrorMessage(null)).toBe(START_FAILED_MESSAGE);
  });
});

describe('planRolledHp', () => {
  const monsters = new Map([
    ['goblin', { hit_points: 7, hit_dice: '2d6' }],
    ['blob', { hit_points: 20, hit_dice: null }],
    ['broken', { hit_points: null, hit_dice: '1d8' }],
  ]);
  it('rolls the hit dice with the given rng', () => {
    // rng 0 rolls a 1 on every die: 2d6 = 2
    expect(planRolledHp([{ combatantId: 'c1', monsterSlug: 'goblin' }], monsters, () => 0)).toEqual([{ combatantId: 'c1', hp: 2 }]);
  });
  it('falls back to the average without hit dice', () => {
    expect(planRolledHp([{ combatantId: 'c1', monsterSlug: 'blob' }], monsters, () => 0)).toEqual([{ combatantId: 'c1', hp: 20 }]);
  });
  it('skips player tokens, unknown monsters and monsters without hit points', () => {
    const plan = planRolledHp(
      [
        { combatantId: 'p', monsterSlug: null },
        { combatantId: 'u', monsterSlug: 'nope' },
        { combatantId: 'b', monsterSlug: 'broken' },
      ],
      monsters,
      () => 0,
    );
    expect(plan).toEqual([]);
  });
});
