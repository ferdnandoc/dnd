import { describe, expect, it } from 'vitest';
import {
  MAP_IMAGE_MAX_BYTES,
  describeFailure,
  formatMegabytes,
  mapNameFromFile,
  safeFileName,
  saveButtonState,
  validateMapImage,
  validateSheetBasics,
} from './formMessages';

describe('validateMapImage', () => {
  it('accepts png and jpg', () => {
    expect(validateMapImage({ name: 'a.png', type: 'image/png', size: 1000 })).toBeNull();
    expect(validateMapImage({ name: 'a.JPEG', type: '', size: 1000 })).toBeNull();
  });
  it('rejects other formats and says what to choose', () => {
    expect(validateMapImage({ name: 'a.gif', type: 'image/gif', size: 10 })).toMatch(/PNG or JPG/);
  });
  it('rejects big and empty files with the numbers', () => {
    expect(validateMapImage({ name: 'a.png', type: 'image/png', size: MAP_IMAGE_MAX_BYTES + 1 })).toMatch(/limit is 20 MB/);
    expect(validateMapImage({ name: 'a.png', type: 'image/png', size: 0 })).toMatch(/empty/);
  });
  it('formats megabytes', () => {
    expect(formatMegabytes(4.25 * 1024 * 1024)).toBe('4.3 MB');
    expect(formatMegabytes(20 * 1024 * 1024)).toBe('20 MB');
  });
});

describe('mapNameFromFile', () => {
  it('drops the extension and separators', () => {
    expect(mapNameFromFile('goblin_cave-v2.PNG')).toBe('goblin cave v2');
    expect(mapNameFromFile('  Tavern   Night.jpeg')).toBe('Tavern Night');
  });
  it('keeps a dotless name and caps the length', () => {
    expect(mapNameFromFile('dungeon')).toBe('dungeon');
    expect(mapNameFromFile(`${'x'.repeat(200)}.png`)).toHaveLength(80);
  });
});

describe('safeFileName', () => {
  it('removes folders and odd characters', () => {
    expect(safeFileName('my map (1).png')).toBe('my-map-1-.png');
    expect(safeFileName('???')).toBe('file');
  });
});

describe('describeFailure', () => {
  it('never echoes the raw error text', () => {
    const text = describeFailure({ message: 'duplicate key value violates unique constraint "x"' }, 'create the character');
    expect(text).not.toContain('duplicate key');
    expect(text).toContain('Could not create the character.');
  });
  it('names the cause', () => {
    expect(describeFailure({ code: '42501' }, 'save')).toMatch(/permission/);
    expect(describeFailure({ code: '23505' }, 'save')).toMatch(/already exists/);
    expect(describeFailure({ statusCode: '413', message: 'The object exceeded the maximum allowed size' }, 'upload the map')).toMatch(/too large/);
    expect(describeFailure({ message: 'new row violates row-level security policy' }, 'upload the map')).toMatch(/permission/);
    expect(describeFailure(null, 'save', { online: false })).toMatch(/offline/);
    expect(describeFailure(null, 'save')).toMatch(/Try again/);
  });
});

describe('saveButtonState', () => {
  it('goes Save changes, Saving..., Saved', () => {
    expect(saveButtonState({ dirty: true, pending: false, justSaved: false })).toEqual({ label: 'Save changes', disabled: false, busy: false });
    expect(saveButtonState({ dirty: true, pending: true, justSaved: false }).label).toBe('Saving...');
    expect(saveButtonState({ dirty: false, pending: false, justSaved: true })).toEqual({ label: 'Saved', disabled: true, busy: false });
  });
  it('is disabled with nothing to save', () => {
    expect(saveButtonState({ dirty: false, pending: false, justSaved: false }).disabled).toBe(true);
  });
});

describe('validateSheetBasics', () => {
  it('reports the name and the level separately', () => {
    expect(validateSheetBasics({ name: '  ', level: 3 })).toEqual({ name: 'Give the character a name.', level: null });
    expect(validateSheetBasics({ name: 'Ana', level: 21 }).level).toMatch(/1 to 20/);
    expect(validateSheetBasics({ name: 'Ana', level: 5 })).toEqual({ name: null, level: null });
  });
});
