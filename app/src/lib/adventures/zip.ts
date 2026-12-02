import { unzipSync } from 'fflate';
import type { Issue } from './messages';
import { issue } from './messages';

export type PackageFiles = Map<string, Uint8Array>;

export const LIMITS = {
  packageBytes: 300 * 1024 * 1024,
  adventureJsonBytes: 2 * 1024 * 1024,
  bookJsonBytes: 5 * 1024 * 1024,
  imageBytes: 20 * 1024 * 1024,
} as const;

export function maxBytesFor(name: string): number {
  if (name === 'adventure.json') return LIMITS.adventureJsonBytes;
  if (name === 'book.json') return LIMITS.bookJsonBytes;
  return LIMITS.imageBytes;
}

function unsafeName(name: string): boolean {
  return (
    name.startsWith('/') ||
    name.includes('\\') ||
    name.includes('\0') ||
    name.split('/').some((p) => p === '..' || p === '.')
  );
}

/**
 * Reads a .dndmod (zip) in memory. Entries that are too big, unsafe or
 * compressed with an unsupported method are skipped and reported; the
 * declared sizes are checked before anything is inflated (zip bomb guard).
 * Throws when the bytes are not a readable zip.
 */
export function readDndmod(bytes: Uint8Array): { files: PackageFiles; issues: Issue[] } {
  const issues: Issue[] = [];
  const files: PackageFiles = new Map();
  let total = 0;
  const raw = unzipSync(bytes, {
    filter: (f) => {
      if (f.name.endsWith('/')) return false;
      if (unsafeName(f.name)) {
        issues.push(issue('error', 'zip_entry_unsafe', f.name, '', { name: f.name }));
        return false;
      }
      const limit = maxBytesFor(f.name);
      if (f.originalSize > limit) {
        issues.push(
          issue('error', 'file_too_large', f.name, '', { name: f.name, size: f.originalSize, limit }),
        );
        return false;
      }
      total += f.originalSize;
      if (total > LIMITS.packageBytes) {
        issues.push(issue('error', 'package_too_large', f.name, '', { limit: LIMITS.packageBytes }));
        return false;
      }
      return true;
    },
  });
  for (const [name, data] of Object.entries(raw)) files.set(name, data);
  return { files, issues };
}
