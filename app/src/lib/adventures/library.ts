import type { Adventure, Book } from './schemas';
import { compareVersions, monsterSlugs } from './install';

/**
 * Pure logic of the adventure library: the site admin uploads a package once, any game master
 * installs it from a list. No network, no DOM. The table and the private bucket are in
 * supabase/migrations/20261222120000_adventure_library.sql.
 */

export const LIBRARY_BUCKET = 'adventure-library';
export const LIBRARY_MAX_BYTES = 300 * 1024 * 1024;

/** The admin can send either extension; both are the same zip. */
export const LIBRARY_FILE_RE = /\.(dndmod|zip)$/i;

/** Titles and slugs only: enough for the admin's detail view, never map images or Book text. */
export interface LibraryOutline {
  scenes: { key: string; name: string; start: boolean }[];
  monsters: { slug: string; count: number }[];
  book: { title: string; version: string; sections: { id: string; title: string; level: number }[] } | null;
}

/** A row of adventure_library as the pages read it. */
export interface LibraryEntry {
  id: string;
  slug: string;
  title: string;
  version: string;
  edition: string;
  source: string;
  license: string;
  attribution: string;
  summary: string | null;
  level_min: number;
  level_max: number;
  scene_count: number;
  monster_count: number;
  book_title: string | null;
  book_section_count: number;
  outline: LibraryOutline | Record<string, never>;
  package_path: string;
  package_sha256: string;
  package_bytes: number;
  created_at: string;
  updated_at: string;
}

/** Columns the list pages ask for (no outline: the detail view asks for it per row). */
export const LIBRARY_LIST_COLUMNS =
  'id, slug, title, version, edition, source, license, attribution, summary, level_min, level_max, scene_count, monster_count, book_title, book_section_count, package_path, package_sha256, package_bytes, created_at, updated_at';

/** {slug}/{sha256}.dndmod: one object per (adventure, content); matches the CHECK and the storage policy. */
export function libraryPackagePath(slug: string, sha256: string): string {
  return `${slug}/${sha256}.dndmod`;
}

export function buildOutline(adventure: Adventure, book: Book | undefined): LibraryOutline {
  const start = adventure.adventure.starting_scene;
  return {
    scenes: adventure.scenes.map((s) => ({ key: s.key, name: s.name, start: s.key === start })),
    monsters: [...monsterSlugs(adventure)].map(([slug, count]) => ({ slug, count })).sort((a, b) => a.slug.localeCompare(b.slug)),
    book: book
      ? {
          title: book.book.title,
          version: book.book.version,
          sections: book.sections.map((s) => ({ id: s.id, title: s.title, level: s.level })),
        }
      : null,
  };
}

export interface LibraryRowInput {
  slug: string;
  title: string;
  version: string;
  edition: string;
  source: string;
  license: string;
  attribution: string;
  summary: string | null;
  level_min: number;
  level_max: number;
  scene_count: number;
  monster_count: number;
  book_title: string | null;
  book_section_count: number;
  outline: LibraryOutline;
  package_path: string;
  package_sha256: string;
  package_bytes: number;
}

/** The row to upsert for a validated package; `sha256` and `bytes` describe the file as uploaded. */
export function buildLibraryRow(
  adventure: Adventure,
  book: Book | undefined,
  file: { sha256: string; bytes: number },
): LibraryRowInput {
  const info = adventure.adventure;
  return {
    slug: info.slug,
    title: info.title,
    version: info.version,
    edition: info.edition,
    source: info.source,
    license: info.license,
    attribution: info.attribution,
    summary: info.summary ?? null,
    level_min: info.levels.min,
    level_max: info.levels.max,
    scene_count: adventure.scenes.length,
    monster_count: monsterSlugs(adventure).size,
    book_title: book ? book.book.title : null,
    book_section_count: book ? book.sections.length : 0,
    outline: buildOutline(adventure, book),
    package_path: libraryPackagePath(info.slug, file.sha256),
    package_sha256: file.sha256,
    package_bytes: file.bytes,
  };
}

export type LibraryState = 'not_installed' | 'up_to_date' | 'update_available' | 'installed_newer';

export interface LibraryStatus {
  state: LibraryState;
  installedVersion: string | null;
  label: string;
}

/** Where a library entry stands in one campaign, from the version the campaign has (null: never installed). */
export function libraryStatus(libraryVersion: string, installedVersion: string | null | undefined): LibraryStatus {
  if (!installedVersion) return { state: 'not_installed', installedVersion: null, label: 'Not installed in this campaign' };
  const d = compareVersions(libraryVersion, installedVersion);
  if (d > 0) {
    return { state: 'update_available', installedVersion, label: `New version available (installed ${installedVersion})` };
  }
  if (d < 0) {
    return { state: 'installed_newer', installedVersion, label: `Installed version ${installedVersion} is newer than the library` };
  }
  return { state: 'up_to_date', installedVersion, label: `Installed (version ${installedVersion})` };
}

/** Map of adventure slug to installed version from the campaign's adventure_installs rows. */
export function installedVersions(rows: ReadonlyArray<{ adventure_slug: string; version: string }>): Map<string, string> {
  return new Map(rows.map((r) => [r.adventure_slug, r.version]));
}

/**
 * Null when the downloaded package is the one the library row describes; otherwise the message for
 * the game master. Guards against a swapped or truncated file before the install preview.
 */
export function checkDownloadedFile(
  entry: Pick<LibraryEntry, 'package_sha256' | 'package_bytes'>,
  size: number,
  sha256: string | null,
): string | null {
  if (size !== entry.package_bytes || (sha256 !== null && sha256 !== entry.package_sha256)) {
    return 'The downloaded file does not match the library entry. Try again, and if it keeps happening ask the site owner to upload it again.';
  }
  return null;
}

/** Slug and version inside the (already hash-checked) package against the library entry. */
export function checkDownloaded(
  entry: Pick<LibraryEntry, 'slug' | 'version'>,
  adventure: Adventure | undefined,
): string | null {
  if (adventure && (adventure.adventure.slug !== entry.slug || adventure.adventure.version !== entry.version)) {
    return 'The file in the library does not match its entry. Ask the site owner to upload it again.';
  }
  return null;
}

export type UploadPlan =
  | { kind: 'new' }
  | { kind: 'same' }
  | { kind: 'replace'; from: string; direction: 'newer' | 'older' | 'same_version' };

/** What the admin's upload does given what the library already holds for the slug. */
export function planUpload(
  next: { slug: string; version: string; sha256: string },
  existing: ReadonlyArray<{ slug: string; version: string; package_sha256: string }>,
): UploadPlan {
  const cur = existing.find((e) => e.slug === next.slug);
  if (!cur) return { kind: 'new' };
  if (cur.package_sha256 === next.sha256) return { kind: 'same' };
  const d = compareVersions(next.version, cur.version);
  return { kind: 'replace', from: cur.version, direction: d > 0 ? 'newer' : d < 0 ? 'older' : 'same_version' };
}

/** "320 KB" under a megabyte, "4.3 MB" above: package sizes in the admin lists. */
export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  const mb = bytes / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}

/** "Levels 1 to 3" / "Level 5". */
export function levelsText(min: number, max: number): string {
  return min === max ? `Level ${min}` : `Levels ${min} to ${max}`;
}

export function countText(n: number, one: string, many: string = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
