import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { SOUND_THEMES } from './soundThemes';
import { SOUNDTRACK_CATALOG } from './soundtrackCatalog';

const app = join(__dirname, '..', '..');

it('matches the files and the rows of the migrations', () => {
  expect(readdirSync(join(app, 'public/soundtrack')).sort()).toEqual(SOUNDTRACK_CATALOG.map((t) => t.file).sort());
  const sql = readFileSync(join(app, 'supabase/migrations/20270103190000_soundtrack_catalog.sql'), 'utf8');
  // Tracks that got a new length later.
  const later = readFileSync(join(app, 'supabase/migrations/20270103210000_soundtrack_never_stops.sql'), 'utf8');
  const text = (s: string | null) => (s === null ? 'null' : `'${s.replace(/'/g, "''")}'`);
  for (const t of SOUNDTRACK_CATALOG) {
    const path = text(`builtin/${t.file}`);
    const row = `(${text(t.theme)}, ${text(t.mood)}, ${text(t.name)}, ${path}, `;
    if (later.includes(path)) {
      expect(sql).toContain(row);
      expect(later).toContain(`(${path}, ${t.seconds})`);
    } else expect(sql).toContain(`${row}${t.seconds})`);
  }
  expect(sql.match(/'builtin\/[a-z0-9-]+\.mp3'/g)).toHaveLength(SOUNDTRACK_CATALOG.length);
});

it('has music for every theme, and for any fight', () => {
  for (const { key } of SOUND_THEMES) expect(SOUNDTRACK_CATALOG.some((t) => t.theme === key && t.mood === 'explore'), key).toBe(true);
  expect(SOUNDTRACK_CATALOG.some((t) => t.theme === null && t.mood === 'combat')).toBe(true);
});
