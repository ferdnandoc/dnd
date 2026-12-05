import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  applyMonsterOverrides,
  applySpellOverride,
  MONSTER_ACTION_OVERRIDES,
  SPELL_ROLL_OVERRIDES,
} from '@/lib/automationOverrides';
import { parseMonsterActions } from '@/lib/monsterActions';
import { validateRollConfig } from '@/lib/spells';
import { damageTerms } from '@/lib/sheetRolls';

type Seed = { slug: string; actions?: { name: string }[] };
const dir = join(__dirname, '../../supabase/seed-data');
const read = (f: string) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as Seed[];
const spellSlugs = new Set([...read('spells.json'), ...read('books/spells.json')].map((s) => s.slug));
const monsters = [...read('monsters.json'), ...read('books/monsters.json')];

describe('automation overrides reference real data', () => {
  it('every spell override names a spell in the seed JSON', () => {
    for (const slug of Object.keys(SPELL_ROLL_OVERRIDES)) expect(spellSlugs.has(slug), slug).toBe(true);
  });

  it('every monster override names a monster and one of its actions', () => {
    for (const [slug, byName] of Object.entries(MONSTER_ACTION_OVERRIDES)) {
      const monster = monsters.find((m) => m.slug === slug);
      expect(monster, slug).toBeDefined();
      for (const name of Object.keys(byName)) {
        expect(monster?.actions?.some((a) => a.name === name), `${slug}/${name}`).toBe(true);
      }
    }
  });

  it('spell overrides are valid roll configs and monster dice are rollable', () => {
    for (const cfg of Object.values(SPELL_ROLL_OVERRIDES)) expect(validateRollConfig(cfg)).toBeNull();
    for (const byName of Object.values(MONSTER_ACTION_OVERRIDES)) {
      for (const parsed of Object.values(byName)) {
        if (parsed.kind === 'other') continue;
        for (const part of parsed.damage) expect(damageTerms(part.dice, 0), part.dice).not.toBeNull();
      }
    }
  });
});

describe('applying overrides', () => {
  it('keeps the parsed fields the override does not list', () => {
    expect(applySpellOverride('delayed-blast-fireball', { save: 'dex', confirmed: false })).toEqual({
      save: 'dex',
      confirmed: false,
      damage_dice: '12d6',
      damage_type: 'fire',
      per_slot_dice: '1d6',
    });
  });

  it('leaves spells without an entry untouched', () => {
    const cfg = { attack: true };
    expect(applySpellOverride('fire-bolt', cfg)).toBe(cfg);
  });

  it('replaces only the named actions of the named monster', () => {
    const half = monsters.find((m) => m.slug === 'half-dragon');
    const out = applyMonsterOverrides('half-dragon', parseMonsterActions(half?.actions));
    expect(out.find((a) => a.name === "Dragon's Breath")?.parsed).toMatchObject({ kind: 'save', dc: 14, halfOnSuccess: true });
    expect(out.find((a) => a.name === 'Multiattack')?.parsed.kind).toBe('other');
    expect(applyMonsterOverrides('aboleth', out)).toBe(out);
  });
});
