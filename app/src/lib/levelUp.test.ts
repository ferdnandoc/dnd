import { describe, expect, it } from 'vitest';
import { addHitDie, averageGain, canLevelUp, hpGain } from './levelUp';

describe('level up', () => {
  it('average gain is half the die plus one', () => {
    expect(averageGain(8)).toBe(5);
    expect(averageGain(12)).toBe(7);
    expect(averageGain(6)).toBe(4);
  });
  it('adds Constitution and never gains less than 1', () => {
    expect(hpGain(8, 2, 'average', () => 0)).toBe(7);
    expect(hpGain(6, -5, 'roll', () => 0)).toBe(1);
    expect(hpGain(10, 0, 'roll', () => 0.99)).toBe(10);
  });
  it('grows the hit dice pool', () => {
    expect(addHitDie('3d8', 8)).toBe('4d8');
    expect(addHitDie('3d8', 6)).toBe('3d8+1d6');
    expect(addHitDie('', 10)).toBe('1d10');
  });
  it('stops at level 20', () => {
    expect(canLevelUp(19)).toBe(true);
    expect(canLevelUp(20)).toBe(false);
  });
});
