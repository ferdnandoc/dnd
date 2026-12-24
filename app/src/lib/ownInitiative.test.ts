import { describe, expect, it } from 'vitest';
import { canRollOwnInitiative, ownInitiativeTargets } from '@/lib/ownInitiative';

const own = { id: 'a', isPc: true, isOwn: true, initiative: null };

describe('canRollOwnInitiative', () => {
  it('allows an own unrolled character in setup', () => {
    expect(canRollOwnInitiative(0, own)).toBe(true);
  });
  it('refuses once rolled, after round 1, for others and for monsters', () => {
    expect(canRollOwnInitiative(0, { ...own, initiative: 12 })).toBe(false);
    expect(canRollOwnInitiative(0, { ...own, initiative: 0 })).toBe(false);
    expect(canRollOwnInitiative(1, own)).toBe(false);
    expect(canRollOwnInitiative(0, { ...own, isOwn: false })).toBe(false);
    expect(canRollOwnInitiative(0, { ...own, isPc: false })).toBe(false);
  });
});

describe('ownInitiativeTargets', () => {
  it('lists only the own unrolled combatants', () => {
    const list = [own, { ...own, id: 'b', initiative: 3 }, { ...own, id: 'c', isOwn: false }, { ...own, id: 'd' }];
    expect(ownInitiativeTargets(0, list)).toEqual(['a', 'd']);
    expect(ownInitiativeTargets(2, list)).toEqual([]);
  });
});
