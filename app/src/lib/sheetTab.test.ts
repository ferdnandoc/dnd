import { describe, expect, it } from 'vitest';
import {
  isSheetShortcut,
  resolveSheetSelection,
  sheetCharactersFor,
  sheetViewer,
  showSheetTab,
  sideColumnClasses,
  type SheetOption,
} from './sheetTab';

const opts: SheetOption[] = [
  { id: 'c3', name: 'Zed', owner_user_id: 'u1' },
  { id: 'c1', name: 'Ana', owner_user_id: 'u1' },
  { id: 'c2', name: 'Bob', owner_user_id: 'u2' },
  { id: 'c4', name: 'Npc', owner_user_id: null },
];

describe('sheetViewer', () => {
  it('is the player themself', () => expect(sheetViewer({ isDm: false, userId: 'u1', viewAs: 'u2' })).toBe('u1'));
  it('is the emulated player for the game master', () => expect(sheetViewer({ isDm: true, userId: 'dm', viewAs: 'u2' })).toBe('u2'));
  it('is the game master without View as', () => expect(sheetViewer({ isDm: true, userId: 'dm', viewAs: null })).toBe('dm'));
});

describe('sheetCharactersFor', () => {
  it('keeps only the viewer sheets, sorted by name', () => {
    expect(sheetCharactersFor(opts, 'u1').map((o) => o.id)).toEqual(['c1', 'c3']);
  });
  it('never returns another player or an ownerless sheet', () => {
    expect(sheetCharactersFor(opts, 'u9')).toEqual([]);
    expect(sheetCharactersFor(opts, 'u2').map((o) => o.id)).toEqual(['c2']);
  });
});

describe('showSheetTab', () => {
  it('always shows for players', () => expect(showSheetTab({ isDm: false, mineCount: 0, viewAs: null })).toBe(true));
  it('hides for a game master without sheets', () => expect(showSheetTab({ isDm: true, mineCount: 0, viewAs: null })).toBe(false));
  it('shows for a game master with a sheet', () => expect(showSheetTab({ isDm: true, mineCount: 1, viewAs: null })).toBe(true));
  it('shows while looking as a player', () => expect(showSheetTab({ isDm: true, mineCount: 0, viewAs: 'u2' })).toBe(true));
});

describe('resolveSheetSelection', () => {
  const list = sheetCharactersFor(opts, 'u1');
  it('keeps a valid preference', () => expect(resolveSheetSelection(list, 'c3')).toBe('c3'));
  it('falls back to the first', () => expect(resolveSheetSelection(list, 'gone')).toBe('c1'));
  it('is null without sheets', () => expect(resolveSheetSelection([], 'c1')).toBeNull());
});

describe('isSheetShortcut', () => {
  const base = { altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, code: 'KeyS' };
  it('matches Alt+S', () => expect(isSheetShortcut(base)).toBe(true));
  it('rejects other modifiers and keys', () => {
    expect(isSheetShortcut({ ...base, ctrlKey: true })).toBe(false);
    expect(isSheetShortcut({ ...base, altKey: false })).toBe(false);
    expect(isSheetShortcut({ ...base, code: 'KeyD' })).toBe(false);
  });
});

describe('sideColumnClasses', () => {
  it('widens for sheet and book', () => {
    expect(sideColumnClasses('none')).toContain('20rem');
    expect(sideColumnClasses('book')).toContain('28rem');
    expect(sideColumnClasses('sheet')).toContain('22rem');
  });
});
