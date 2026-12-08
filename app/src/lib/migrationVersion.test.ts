import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { nextMigrationVersion, parseMigrationFile } from './migrationVersion';

const MIGRATIONS_DIR = fileURLToPath(new URL('../../supabase/migrations', import.meta.url));

describe('nextMigrationVersion', () => {
  it('uses the current UTC time when it is after every existing version', () => {
    const now = new Date(Date.UTC(2027, 2, 4, 5, 6, 7));
    expect(nextMigrationVersion(['20261201120000'], now)).toBe('20270304050607');
  });

  it('goes one hour after the last version when that one is in the future', () => {
    const now = new Date(Date.UTC(2026, 11, 8, 3, 0, 0));
    expect(nextMigrationVersion(['20261201120000', '20270102120000'], now)).toBe('20270102130000');
  });

  it('rolls over the day', () => {
    const now = new Date(Date.UTC(2026, 0, 1));
    expect(nextMigrationVersion(['20261231230000'], now)).toBe('20270101000000');
  });

  it('works with no existing migration', () => {
    const now = new Date(Date.UTC(2026, 11, 8, 3, 4, 5));
    expect(nextMigrationVersion([], now)).toBe('20261208030405');
  });
});

describe('parseMigrationFile', () => {
  it('splits version and name', () => {
    expect(parseMigrationFile('20261231230000_combat_declare_cast.sql')).toEqual({
      version: '20261231230000',
      name: 'combat_declare_cast',
    });
  });

  it('rejects files that do not follow the pattern', () => {
    expect(parseMigrationFile('notes.md')).toBeNull();
    expect(parseMigrationFile('2026_bad.sql')).toBeNull();
    expect(parseMigrationFile('20261231230000_Bad-Name.sql')).toBeNull();
  });
});

describe('supabase/migrations', () => {
  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql'));

  it('every file follows <14 digits>_<snake_case>.sql', () => {
    expect(files.filter((f) => parseMigrationFile(f) === null)).toEqual([]);
  });

  it('every version is unique', () => {
    const versions = files.map((f) => f.slice(0, 14));
    expect(versions.filter((v, i) => versions.indexOf(v) !== i)).toEqual([]);
  });
});
