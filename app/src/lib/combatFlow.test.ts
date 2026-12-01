import { describe, expect, it } from 'vitest';
import {
  builderSaveError,
  combatPhase,
  emptySearchMessage,
  hiddenMonsterTokenIds,
  revealResultText,
  rolledSummary,
  rollButtonLabel,
} from '@/lib/combatFlow';

describe('rolledSummary', () => {
  it('says n of m rolled', () => {
    expect(rolledSummary(2, 5)).toBe('2 of 5 rolled');
    expect(rolledSummary(0, 0)).toBe('0 of 0 rolled');
  });
});

describe('combatPhase', () => {
  it('asks to add combatants first', () => {
    const p = combatPhase({ round: 0, initiatives: [] });
    expect(p.phase).toBe('setup');
    expect(p.next).toBe('add');
    expect(p.steps.map((s) => s.state)).toEqual(['next', 'todo', 'todo']);
  });
  it('asks to roll while some are missing, with the count', () => {
    const p = combatPhase({ round: 0, initiatives: [12, null, null] });
    expect(p.next).toBe('roll');
    expect(p.rolled).toBe(1);
    expect(p.allRolled).toBe(false);
    expect(p.steps[0].state).toBe('done');
    expect(p.steps[1].label).toBe('Roll initiative (1 of 3 rolled)');
    expect(p.hint).toContain('1 of 3 rolled');
  });
  it('asks to start round 1 when everyone has initiative', () => {
    const p = combatPhase({ round: 0, initiatives: [12, 3] });
    expect(p.next).toBe('start');
    expect(p.steps.map((s) => s.state)).toEqual(['done', 'done', 'next']);
    expect(p.steps[2].label).toBe('Start round 1');
  });
  it('has exactly one next step', () => {
    for (const initiatives of [[], [null], [1, null], [1, 2]]) {
      expect(combatPhase({ round: 0, initiatives }).steps.filter((s) => s.state === 'next')).toHaveLength(1);
    }
  });
  it('is running from round 1', () => {
    const p = combatPhase({ round: 1, initiatives: [3, 4] });
    expect(p.phase).toBe('running');
    expect(p.steps).toEqual([]);
    expect(p.next).toBeNull();
  });
});

describe('rollButtonLabel', () => {
  it('rolls, rerolls and shows progress', () => {
    expect(rollButtonLabel(false, null)).toBe('Roll initiative');
    expect(rollButtonLabel(true, null)).toBe('Reroll initiative');
    expect(rollButtonLabel(false, { done: 1, total: 4 })).toBe('Rolling 2 of 4...');
    expect(rollButtonLabel(false, { done: 4, total: 4 })).toBe('Rolling 4 of 4...');
  });
});

describe('hiddenMonsterTokenIds', () => {
  const tokens = [
    { id: 't1', visible_to_players: false },
    { id: 't2', visible_to_players: true },
    { id: 't3', visible_to_players: false },
    { id: 't4', visible_to_players: false },
  ];
  it('lists hidden monster tokens only', () => {
    const combatants = [
      { tokenId: 't1', isPc: false, monsterSlug: 'goblin' },
      { tokenId: 't2', isPc: false, monsterSlug: 'goblin' },
      { tokenId: 't3', isPc: true, monsterSlug: null },
      { tokenId: 't4', isPc: false, monsterSlug: null },
    ];
    expect(hiddenMonsterTokenIds(combatants, tokens)).toEqual(['t1']);
  });
});

describe('revealResultText', () => {
  it('reports success and partial failure', () => {
    expect(revealResultText(1, 0)).toBe('1 monster is now visible to players.');
    expect(revealResultText(2, 0)).toBe('2 monsters are now visible to players.');
    expect(revealResultText(1, 2)).toContain('2 of 3 monsters could not be revealed');
  });
});

describe('builderSaveError', () => {
  it('names the cause', () => {
    expect(builderSaveError('unknown monster goblin-x')).toContain('Unknown monster (goblin-x)');
    expect(builderSaveError('monster not available in this campaign')).toContain('not available in this campaign');
    expect(builderSaveError('not the campaign dm')).toBe('Only the game master can add monsters.');
    expect(builderSaveError('too many combatants')).toContain('too many combatants');
    expect(builderSaveError('invalid monsters')).toContain('invalid data');
  });
  it('tells offline from other failures', () => {
    expect(builderSaveError('TypeError: Failed to fetch')).toContain('offline');
    expect(builderSaveError('anything', false)).toContain('offline');
    expect(builderSaveError('boom')).toContain('Could not save the encounter');
    expect(builderSaveError(null)).toContain('Could not save the encounter');
  });
});

describe('emptySearchMessage', () => {
  it('separates an empty compendium from a search with no match', () => {
    expect(emptySearchMessage({ query: 'gob', maxCr: null, isAdmin: true })).toEqual({
      text: 'No matches for "gob". Try another name.',
      adminLink: false,
    });
    expect(emptySearchMessage({ query: '', maxCr: null, isAdmin: true })).toEqual({
      text: 'No monsters in the compendium yet.',
      adminLink: true,
    });
    const player = emptySearchMessage({ query: '  ', maxCr: null, isAdmin: false });
    expect(player.adminLink).toBe(false);
    expect(player.text).toContain('Ask a site admin');
  });
  it('explains a Max CR that filters everything out', () => {
    expect(emptySearchMessage({ query: '', maxCr: 0.25, isAdmin: false }).text).toContain('Max CR');
    expect(emptySearchMessage({ query: 'x', maxCr: 1, isAdmin: false }).text).toContain('higher Max CR');
  });
});
