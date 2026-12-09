import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Lists private/compendium-tokens/<category>/*.webp and rewrites src/lib/compendium/compendiumTokens.json.
const root = join(__dirname, '../private/compendium-tokens');

const index: Record<string, string[]> = {};
if (existsSync(root)) {
  for (const category of readdirSync(root).sort()) {
    const dir = join(root, category);
    if (!statSync(dir).isDirectory()) continue;
    index[category] = readdirSync(dir).filter((f) => f.endsWith('.webp')).map((f) => f.replace(/\.webp$/, '')).sort();
  }
}

writeFileSync(join(__dirname, '../src/lib/compendium/compendiumTokens.json'), JSON.stringify(index, null, 2) + '\n');
console.log(Object.entries(index).map(([c, n]) => `${c}: ${n.length}`).join(', '));
