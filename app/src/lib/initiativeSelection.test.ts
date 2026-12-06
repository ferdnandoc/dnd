import { describe, expect, it } from 'vitest';
import { missingInitiative, needsOverwriteConfirm, selectInitiativeTargets, type SelectableCombatant } from '@/lib/initiativeSelection';

const fight: SelectableCombatant[] = [
  { id: 'pc1', isPc: true, initiative: 15 },
  { id: 'pc2', isPc: true, initiative: null },
  { id: 'm1', isPc: false, initiative: null },
  { id: 'm2', isPc: false, initiative: 9 },
  { id: 'm3', isPc: false, initiative: null },
];

describe('selectInitiativeTargets', () => {
  it('missing rolls only combatants without a value', () => {
    expect(selectInitiativeTargets(fight, { kind: 'missing' }).targets).toEqual(['pc2', 'm1', 'm3']);
  });

  it('all monsters keeps rolled monsters and never touches players', () => {
    const s = selectInitiativeTargets(fight, { kind: 'monsters' });
    expect(s.targets).toEqual(['m1', 'm3']);
    expect(s.keptRolled).toEqual(['m2']);
  });

  it('missing monsters skips players and rolled monsters', () => {
    const s = selectInitiativeTargets(fight, { kind: 'missingMonsters' });
    expect(s.targets).toEqual(['m1', 'm3']);
    expect(s.keptRolled).toEqual([]);
  });

  it('selected rolls the chosen ones, a missing player included', () => {
    expect(selectInitiativeTargets(fight, { kind: 'selected', ids: ['m3', 'pc2'] }).targets).toEqual(['pc2', 'm3']);
  });

  it('does not overwrite a rolled value unless asked', () => {
    const s = selectInitiativeTargets(fight, { kind: 'selected', ids: ['pc1', 'm1'] });
    expect(s.targets).toEqual(['m1']);
    expect(s.keptRolled).toEqual(['pc1']);
    const o = selectInitiativeTargets(fight, { kind: 'selected', ids: ['pc1', 'm1'] }, true);
    expect(o.targets).toEqual(['pc1', 'm1']);
    expect(o.keptRolled).toEqual([]);
  });

  it('all with overwrite is the Roll all shortcut; without it only fills gaps', () => {
    expect(selectInitiativeTargets(fight, { kind: 'all' }, true).targets).toHaveLength(5);
    expect(selectInitiativeTargets(fight, { kind: 'all' }).targets).toEqual(['pc2', 'm1', 'm3']);
  });

  it('reports ids that are not in the fight', () => {
    const s = selectInitiativeTargets(fight, { kind: 'selected', ids: ['ghost', 'm1', 'm1'] });
    expect(s.targets).toEqual(['m1']);
    expect(s.unknown).toEqual(['ghost']);
  });

  it('handles an empty fight', () => {
    expect(selectInitiativeTargets([], { kind: 'all' }, true).targets).toEqual([]);
  });
});

describe('missingInitiative', () => {
  it('splits missing players and monsters', () => {
    expect(missingInitiative(fight)).toEqual({ players: ['pc2'], monsters: ['m1', 'm3'] });
  });
});

describe('needsOverwriteConfirm', () => {
  it('is true when an explicit scope would replace a rolled value', () => {
    expect(needsOverwriteConfirm(fight, { kind: 'all' })).toBe(true);
    expect(needsOverwriteConfirm(fight, { kind: 'selected', ids: ['pc1'] })).toBe(true);
  });
  it('is false when everything in scope is still empty', () => {
    expect(needsOverwriteConfirm(fight, { kind: 'missing' })).toBe(false);
    expect(needsOverwriteConfirm(fight, { kind: 'selected', ids: ['m1'] })).toBe(false);
  });
});
