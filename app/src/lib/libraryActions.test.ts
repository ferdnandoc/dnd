import { describe, expect, it } from 'vitest';
import { importFailureMessage, libraryLine } from './libraryActions';

describe('importFailureMessage', () => {
  it('explains a refusal by the database as a membership problem', () => {
    expect(importFailureMessage({ code: '42501' })).toBe(
      'Could not import the character. You can only import into a campaign you belong to.',
    );
    expect(importFailureMessage({ message: 'new row violates row-level security policy for table "characters"' })).toContain('belong to');
  });
  it('explains a sheet that is gone', () => {
    expect(importFailureMessage({ code: 'P0002' })).toContain('no longer in your library');
  });
  it('says offline first and never shows the raw message', () => {
    expect(importFailureMessage({ code: '42501' }, false)).toContain('offline');
    expect(importFailureMessage({ message: 'secret internals' })).not.toContain('secret');
  });
});

describe('libraryLine', () => {
  it('joins what is known', () => {
    expect(libraryLine({ level: 1, class: 'Wizard', race: 'Elf' })).toBe('Level 1 - Wizard - Elf');
    expect(libraryLine({ level: 3, class: null, race: ' ' })).toBe('Level 3');
  });
});
