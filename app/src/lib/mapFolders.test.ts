import { describe, expect, it } from 'vitest';
import { activeMapNotice, cleanFolderName, groupMaps, stripItems, type FolderLite, type MapLite } from './mapFolders';

const folders: FolderLite[] = [
  { id: 'f2', name: 'Crypt', sort_order: 1 },
  { id: 'f1', name: 'Town', sort_order: 0 },
  { id: 'f3', name: 'Empty', sort_order: 2 },
];
const maps: MapLite[] = [
  { id: 'm1', name: 'Inn', folder_id: 'f1', visible_to_players: true },
  { id: 'm2', name: 'Tomb', folder_id: 'f2', visible_to_players: false },
  { id: 'm3', name: 'Road', folder_id: null, visible_to_players: true },
  { id: 'm4', name: 'Lost', folder_id: 'gone', visible_to_players: true },
];

describe('cleanFolderName', () => {
  it('trims, collapses spaces and bounds the length', () => {
    expect(cleanFolderName('  Big   dungeon ')).toBe('Big dungeon');
    expect(cleanFolderName('x'.repeat(100))).toHaveLength(60);
  });
  it('refuses an empty name', () => {
    expect(cleanFolderName('   ')).toBeNull();
  });
});

describe('groupMaps', () => {
  it('shows the game master every folder in order, then the loose maps', () => {
    const s = groupMaps(maps, folders, true);
    expect(s.map((x) => x.folder?.name ?? null)).toEqual(['Town', 'Crypt', 'Empty', null]);
    expect(s[3].maps.map((m) => m.id)).toEqual(['m3', 'm4']);
  });
  it('shows a player only shown maps and no empty folder', () => {
    const s = groupMaps(maps, folders, false);
    expect(s.map((x) => x.folder?.name ?? null)).toEqual(['Town', null]);
    expect(s.flatMap((x) => x.maps.map((m) => m.id))).toEqual(['m1', 'm3', 'm4']);
  });
  it('always returns one section, even with no maps', () => {
    expect(groupMaps([], [], false)).toEqual([{ folder: null, maps: [] }]);
  });
});

describe('stripItems and activeMapNotice', () => {
  it('flags current, active and hidden', () => {
    const items = stripItems(maps, folders, { isDm: true, currentId: 'm1', activeId: 'm2' });
    expect(items.find((i) => i.id === 'm1')).toMatchObject({ current: true, active: false, folderName: 'Town' });
    expect(items.find((i) => i.id === 'm2')).toMatchObject({ active: true, hidden: true });
  });
  it('a player strip has no hidden map', () => {
    const items = stripItems(maps, folders, { isDm: false, currentId: 'm1', activeId: 'm3' });
    expect(items.map((i) => i.id)).toEqual(['m1', 'm3', 'm4']);
  });
  it('tells where the active map is', () => {
    const items = stripItems(maps, folders, { isDm: false, currentId: 'm1', activeId: 'm3' });
    expect(activeMapNotice(items, 'm3', 'm1')).toEqual({ kind: 'elsewhere', id: 'm3', name: 'Road' });
    expect(activeMapNotice(items, 'm1', 'm1')).toEqual({ kind: 'here' });
    expect(activeMapNotice(items, null, 'm1')).toEqual({ kind: 'none' });
    expect(activeMapNotice(items, 'm2', 'm1')).toEqual({ kind: 'none' });
  });
});
