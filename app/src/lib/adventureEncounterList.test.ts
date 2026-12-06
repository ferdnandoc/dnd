import { describe, expect, it } from 'vitest';
import { groupAdventureEncounters, tokenCountText, type AdventureEncounterRow } from './adventureEncounterList';

const row = (o: Partial<AdventureEncounterRow>): AdventureEncounterRow => ({
  id: 'e1', install_id: 'i1', map_id: 'm1', key: 'k', name: 'Ambush', difficulty: null, notes_md: null, token_keys: [], ...o,
});

describe('groupAdventureEncounters', () => {
  it('groups by installation and sorts', () => {
    const groups = groupAdventureEncounters(
      [
        row({ id: 'a', install_id: 'i2', name: 'Zed' }),
        row({ id: 'b', install_id: 'i1', name: 'Wolves', difficulty: ' Moderate ', notes_md: ' Hidden. ', token_keys: ['a', 'b', 'c'] }),
        row({ id: 'c', install_id: 'i1', name: 'Ambush', map_id: 'gone' }),
      ],
      [{ id: 'i1', title: 'Phandelver' }, { id: 'i2', title: 'Another' }, { id: 'i3', title: 'Empty' }],
      { m1: 'Road' },
    );
    expect(groups.map((g) => g.title)).toEqual(['Another', 'Phandelver']);
    expect(groups[1].encounters.map((e) => e.name)).toEqual(['Ambush', 'Wolves']);
    expect(groups[1].encounters[1]).toEqual({ id: 'b', name: 'Wolves', difficulty: 'Moderate', mapId: 'm1', mapName: 'Road', tokenCount: 3, notes: 'Hidden.' });
    expect(groups[1].encounters[0].mapName).toBeNull();
  });
  it('is empty without encounters', () => {
    expect(groupAdventureEncounters([], [{ id: 'i1', title: 'X' }], {})).toEqual([]);
  });
  it('names token counts', () => {
    expect(tokenCountText(1)).toBe('1 token');
    expect(tokenCountText(0)).toBe('0 tokens');
  });
});
