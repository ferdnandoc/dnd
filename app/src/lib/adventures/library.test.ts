import { describe, expect, it } from 'vitest';
import { adventureSchema, bookSchema } from './schemas';
import {
  LIBRARY_FILE_RE,
  buildLibraryRow,
  buildOutline,
  checkDownloaded,
  checkDownloadedFile,
  countText,
  formatSize,
  installedVersions,
  levelsText,
  libraryPackagePath,
  libraryStatus,
  planUpload,
} from './library';
import { readTemplate } from './testFixtures';

const adventure = adventureSchema.parse(readTemplate('adventure.json'));
const book = bookSchema.parse(readTemplate('book.json'));
const SHA = 'a'.repeat(64);

describe('libraryPackagePath', () => {
  it('is {slug}/{sha256}.dndmod, the shape the CHECK and the storage policy require', () => {
    const p = libraryPackagePath('homebrew_cripta-do-sino', SHA);
    expect(p).toBe(`homebrew_cripta-do-sino/${SHA}.dndmod`);
    expect(p).toMatch(/^[a-z0-9]{1,15}_[a-z0-9]+(-[a-z0-9]+)*\/[0-9a-f]{64}\.dndmod$/);
  });
});

describe('LIBRARY_FILE_RE', () => {
  it('takes .dndmod and .zip in any case, nothing else', () => {
    expect(LIBRARY_FILE_RE.test('a.dndmod')).toBe(true);
    expect(LIBRARY_FILE_RE.test('A.ZIP')).toBe(true);
    expect(LIBRARY_FILE_RE.test('a.json')).toBe(false);
    expect(LIBRARY_FILE_RE.test('a.dndmod.exe')).toBe(false);
  });
});

describe('buildLibraryRow', () => {
  const row = buildLibraryRow(adventure, book, { sha256: SHA, bytes: 1234 });

  it('copies the summary of the validated package', () => {
    const info = adventure.adventure;
    expect(row.slug).toBe(info.slug);
    expect(row.title).toBe(info.title);
    expect(row.version).toBe(info.version);
    expect(row.level_min).toBe(info.levels.min);
    expect(row.level_max).toBe(info.levels.max);
    expect(row.scene_count).toBe(adventure.scenes.length);
    expect(row.book_title).toBe(book.book.title);
    expect(row.book_section_count).toBe(book.sections.length);
    expect(row.package_path).toBe(libraryPackagePath(info.slug, SHA));
    expect(row.package_bytes).toBe(1234);
    expect('updated_at' in row).toBe(false);
  });

  it('counts distinct monster slugs, not tokens', () => {
    expect(row.monster_count).toBe(row.outline.monsters.length);
    expect(row.outline.monsters.every((m) => m.count >= 1)).toBe(true);
  });

  it('has no Book columns without a Book', () => {
    const r = buildLibraryRow(adventure, undefined, { sha256: SHA, bytes: 1 });
    expect(r.book_title).toBeNull();
    expect(r.book_section_count).toBe(0);
    expect(r.outline.book).toBeNull();
  });

  it('fits the limits the table enforces', () => {
    expect(row.scene_count).toBeLessThanOrEqual(50);
    expect(JSON.stringify(row.outline).length).toBeLessThan(262144);
  });
});

describe('buildOutline', () => {
  it('marks the starting scene and lists Book sections by title only', () => {
    const o = buildOutline(adventure, book);
    expect(o.scenes.filter((s) => s.start)).toHaveLength(1);
    expect(o.scenes.find((s) => s.start)?.key).toBe(adventure.adventure.starting_scene);
    expect(Object.keys(o.book!.sections[0]).sort()).toEqual(['id', 'level', 'title']);
  });
});

describe('libraryStatus', () => {
  it('not installed', () => {
    expect(libraryStatus('1.0.0', null).state).toBe('not_installed');
    expect(libraryStatus('1.0.0', undefined).state).toBe('not_installed');
  });
  it('up to date, update available and installed newer, compared as integers', () => {
    expect(libraryStatus('1.0.0', '1.0.0').state).toBe('up_to_date');
    expect(libraryStatus('1.10.0', '1.9.0').state).toBe('update_available');
    expect(libraryStatus('1.9.0', '1.10.0').state).toBe('installed_newer');
  });
  it('says the installed version in the label', () => {
    expect(libraryStatus('2.0.0', '1.0.0').label).toContain('1.0.0');
  });
});

describe('installedVersions', () => {
  it('maps slug to version', () => {
    expect(installedVersions([{ adventure_slug: 'a_b', version: '1.2.3' }]).get('a_b')).toBe('1.2.3');
  });
});

describe('checkDownloadedFile', () => {
  const entry = { package_sha256: SHA, package_bytes: 1234 };
  it('accepts the file the entry describes', () => {
    expect(checkDownloadedFile(entry, 1234, SHA)).toBeNull();
  });
  it('checks the size alone before hashing (sha null)', () => {
    expect(checkDownloadedFile(entry, 1234, null)).toBeNull();
    expect(checkDownloadedFile(entry, 1233, null)).toMatch(/does not match/);
  });
  it('refuses another hash or another size', () => {
    expect(checkDownloadedFile(entry, 1234, 'b'.repeat(64))).toMatch(/does not match/);
    expect(checkDownloadedFile(entry, 99, SHA)).toMatch(/does not match/);
  });
});

describe('checkDownloaded', () => {
  const entry = { slug: adventure.adventure.slug, version: adventure.adventure.version };
  it('accepts the package the entry describes', () => {
    expect(checkDownloaded(entry, adventure)).toBeNull();
  });
  it('refuses another slug or version inside the file', () => {
    expect(checkDownloaded({ ...entry, slug: 'homebrew_other' }, adventure)).toMatch(/does not match/);
    expect(checkDownloaded({ ...entry, version: '9.9.9' }, adventure)).toMatch(/does not match/);
  });
});

describe('planUpload', () => {
  const have = [{ slug: 'hb_x', version: '1.1.0', package_sha256: SHA }];
  it('new slug', () => expect(planUpload({ slug: 'hb_y', version: '1.0.0', sha256: SHA }, have)).toEqual({ kind: 'new' }));
  it('the same file again', () => expect(planUpload({ slug: 'hb_x', version: '1.1.0', sha256: SHA }, have)).toEqual({ kind: 'same' }));
  it('replacement says which direction', () => {
    expect(planUpload({ slug: 'hb_x', version: '1.2.0', sha256: 'b'.repeat(64) }, have)).toEqual({ kind: 'replace', from: '1.1.0', direction: 'newer' });
    expect(planUpload({ slug: 'hb_x', version: '1.0.0', sha256: 'b'.repeat(64) }, have)).toEqual({ kind: 'replace', from: '1.1.0', direction: 'older' });
    expect(planUpload({ slug: 'hb_x', version: '1.1.0', sha256: 'b'.repeat(64) }, have)).toEqual({ kind: 'replace', from: '1.1.0', direction: 'same_version' });
  });
});

describe('formatSize', () => {
  it('uses KB under a megabyte and MB above', () => {
    expect(formatSize(20299)).toBe('20 KB');
    expect(formatSize(1)).toBe('1 KB');
    expect(formatSize(4.5 * 1024 * 1024)).toBe('4.5 MB');
    expect(formatSize(20 * 1024 * 1024)).toBe('20 MB');
  });
});

describe('text helpers', () => {
  it('levelsText and countText', () => {
    expect(levelsText(1, 3)).toBe('Levels 1 to 3');
    expect(levelsText(5, 5)).toBe('Level 5');
    expect(countText(1, 'scene')).toBe('1 scene');
    expect(countText(2, 'scene')).toBe('2 scenes');
  });
});
