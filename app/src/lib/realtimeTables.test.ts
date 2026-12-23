import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const APP = join(__dirname, '..', '..');

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) && !entry.name.includes('.test.') ? [path] : [];
  });
}

function listenedTables(): string[] {
  const found = new Set<string>();
  for (const path of sources(join(APP, 'src'))) {
    for (const match of readFileSync(path, 'utf8').matchAll(/schema: 'public',\s*table: '(\w+)'/g)) found.add(match[1]);
  }
  return [...found].sort();
}

function publishedTables(): Set<string> {
  const dir = join(APP, 'supabase', 'migrations');
  const published = new Set<string>();
  for (const file of readdirSync(dir)) {
    const sql = readFileSync(join(dir, file), 'utf8').replace(/--.*$/gm, '');
    for (const statement of sql.matchAll(/alter publication supabase_realtime add table([^;]+);/gi)) {
      for (const table of statement[1].matchAll(/public\.(\w+)/g)) published.add(table[1]);
    }
  }
  return published;
}

describe('realtime publication', () => {
  // Realtime refuses the whole channel when one of its tables is not published, and nothing shows on screen.
  it('publishes every table the app listens to', () => {
    const listened = listenedTables();
    const published = publishedTables();
    expect(listened).toContain('maps');
    expect(listened.filter((table) => !published.has(table))).toEqual([]);
  });
});
