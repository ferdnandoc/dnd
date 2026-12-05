import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ACTION_GROUPS,
  classifyMonsterAction,
  classifySpellRolls,
  spellHasUnsuggestedDice,
  type ActionGroup,
  type AutomationCategory,
} from '../src/lib/automationCoverage';
import { suggestSpellRolls } from '../src/lib/spells';

export type Source = 'srd' | 'books';

export type ActionEntry = {
  source: Source;
  monsterSlug: string;
  group: ActionGroup;
  name: string;
  category: AutomationCategory;
};
export type SpellEntry = {
  source: Source;
  slug: string;
  category: AutomationCategory;
  unsuggestedDice: boolean;
  hasAttack: boolean;
  hasSave: boolean;
  hasDamage: boolean;
};

const SEED_DIR = join(__dirname, '..', 'supabase', 'seed-data');
const FILES: Record<Source, { monsters: string; spells: string }> = {
  srd: { monsters: join(SEED_DIR, 'monsters.json'), spells: join(SEED_DIR, 'spells.json') },
  books: { monsters: join(SEED_DIR, 'books', 'monsters.json'), spells: join(SEED_DIR, 'books', 'spells.json') },
};

function readArray(path: string): Record<string, unknown>[] {
  const data: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!Array.isArray(data)) throw new Error(`${path} is not a JSON array`);
  return data as Record<string, unknown>[];
}

export function loadMonsterEntries(source: Source): { monsters: number; entries: ActionEntry[] } {
  const monsters = readArray(FILES[source].monsters);
  const entries: ActionEntry[] = [];
  for (const m of monsters) {
    for (const group of ACTION_GROUPS) {
      const list = m[group];
      if (!Array.isArray(list)) continue;
      for (const raw of list) {
        const category = classifyMonsterAction(raw);
        if (category === null) continue;
        entries.push({
          source,
          monsterSlug: String(m.slug),
          group,
          name: String((raw as { name: unknown }).name),
          category,
        });
      }
    }
  }
  return { monsters: monsters.length, entries };
}

export function loadSpellEntries(source: Source): SpellEntry[] {
  return readArray(FILES[source].spells).map((s) => {
    const spell = {
      description: typeof s.description === 'string' ? s.description : null,
      higher_levels: typeof s.higher_levels === 'string' ? s.higher_levels : null,
    };
    const rolls = suggestSpellRolls(spell);
    return {
      source,
      slug: String(s.slug),
      category: classifySpellRolls(spell, rolls),
      unsuggestedDice: spellHasUnsuggestedDice(spell),
      hasAttack: rolls.attack === true,
      hasSave: rolls.save !== undefined,
      hasDamage: Boolean(rolls.damage_dice),
    };
  });
}
