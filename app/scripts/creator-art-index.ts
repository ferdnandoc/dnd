import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Lists public/creator-art/<category>/*.webp and rewrites src/lib/creator/creatorArt.json.
// A category folder that does not exist counts as empty.
const categories = ['class', 'species', 'background', 'subclass'] as const;
const root = join(__dirname, '../public/creator-art');

const index: Record<string, string[]> = {};
for (const category of categories) {
  const dir = join(root, category);
  index[category] = existsSync(dir)
    ? readdirSync(dir).filter((f) => f.endsWith('.webp')).map((f) => f.replace(/\.webp$/, '')).sort()
    : [];
}

writeFileSync(join(__dirname, '../src/lib/creator/creatorArt.json'), JSON.stringify(index, null, 2) + '\n');
console.log(categories.map((c) => `${c}: ${index[c].length}`).join(', '));
