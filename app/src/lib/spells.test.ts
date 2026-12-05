import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  castDamageDice,
  parseRollConfig,
  suggestSpellRolls,
  validateRollConfig,
  type RollConfig,
} from './spells';

type SeedSpell = { slug: string; description: string | null; higher_levels: string | null };

const spells: SeedSpell[] = JSON.parse(
  readFileSync(join(__dirname, '../../supabase/seed-data/spells.json'), 'utf8'),
);

function seed(slug: string): SeedSpell {
  const spell = spells.find((s) => s.slug === slug);
  if (!spell) throw new Error(`missing spell ${slug}`);
  return spell;
}

describe('suggestSpellRolls on real spells', () => {
  const cases: [string, RollConfig][] = [
    ['fireball', { save: 'dex', damage_dice: '8d6', damage_type: 'fire', per_slot_dice: '1d6' }],
    ['fire-bolt', { attack: true, damage_dice: '1d10', damage_type: 'fire' }],
    ['burning-hands', { save: 'dex', damage_dice: '3d6', damage_type: 'fire', per_slot_dice: '1d6' }],
    ['cure-wounds', { heal_dice: '2d8', heal_add_modifier: true, heal_per_slot: '2d8' }],
    ['magic-missile', { damage_dice: '1d4+1', damage_type: 'force', projectiles: { count: 3, hit: 'auto', per_slot: 1 } }],
    ['scorching-ray', { attack: true, damage_dice: '2d6', damage_type: 'fire', projectiles: { count: 3, hit: 'attack', per_slot: 1 } }],
    ['eldritch-blast', { attack: true, damage_dice: '1d10', damage_type: 'force', projectiles: { count: 1, hit: 'attack', char_levels: [5, 11, 17] } }],
    ['shield', {}],
    ['acid-arrow', { attack: true, damage_dice: '4d4', damage_type: 'acid', per_slot_dice: '1d4' }],
    ['guiding-bolt', { attack: true, damage_dice: '4d6', damage_type: 'radiant', per_slot_dice: '1d6' }],
    ['hold-person', { save: 'wis' }],
  ];
  it.each(cases)('%s', (slug, expected) => {
    expect(suggestSpellRolls(seed(slug))).toEqual(expected);
  });
});

describe('suggestSpellRolls synthetic', () => {
  it('returns {} for null texts', () => {
    expect(suggestSpellRolls({ description: null, higher_levels: null })).toEqual({});
  });
  it('detects spell attack case-insensitively', () => {
    expect(suggestSpellRolls({ description: 'Make a MELEE SPELL ATTACK against it.', higher_levels: null }).attack).toBe(true);
  });
  it('takes the first saving throw ability', () => {
    const description = 'It makes a Wisdom saving throw. Later a Dexterity saving throw.';
    expect(suggestSpellRolls({ description, higher_levels: null }).save).toBe('wis');
  });
  it('reads damage with a constant and spaces', () => {
    const r = suggestSpellRolls({ description: 'The target takes 2d8 + 3 Radiant damage.', higher_levels: null });
    expect(r.damage_dice).toBe('2d8+3');
    expect(r.damage_type).toBe('radiant');
  });
  it('reads per slot dice without the word spell', () => {
    const r = suggestSpellRolls({
      description: 'The target takes 2d8 fire damage.',
      higher_levels: 'The damage increases by 1d8 for each slot level above 2.',
    });
    expect(r.per_slot_dice).toBe('1d8');
  });
  it('ignores a non-5e damage word', () => {
    expect(suggestSpellRolls({ description: 'It takes 1d4 less damage.', higher_levels: null })).toEqual({});
    const r = suggestSpellRolls({
      description: 'It takes 1d4 less damage.',
      higher_levels: 'The damage increases by 1d8 for each slot level above 2.',
    });
    expect(r.per_slot_dice).toBeUndefined();
  });
  it('ignores per slot dice when no damage is found', () => {
    const r = suggestSpellRolls({
      description: 'Nothing happens.',
      higher_levels: 'The damage increases by 1d8 for each slot level above 2.',
    });
    expect(r.per_slot_dice).toBeUndefined();
  });
});

describe('suggestSpellRolls over the whole seed', () => {
  it('never throws, suggests valid dice, and attack matches the text exactly', () => {
    expect(spells).toHaveLength(339);
    let attacks = 0;
    let matching = 0;
    for (const spell of spells) {
      const r = suggestSpellRolls(spell);
      expect(validateRollConfig(r)).toBeNull();
      if (r.attack) attacks++;
      if (/spell attack/i.test(spell.description ?? '')) matching++;
    }
    expect(attacks).toBe(matching);
  });
  it('only suggests 5e damage types and none for enlargereduce', () => {
    const types = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'];
    for (const spell of spells) {
      const r = suggestSpellRolls(spell);
      if (r.damage_type !== undefined) expect(types).toContain(r.damage_type);
    }
    expect(suggestSpellRolls(seed('enlargereduce')).damage_dice).toBeUndefined();
  });
});

describe('parseRollConfig', () => {
  it('survives hostile JSON', () => {
    const raw = JSON.parse('{"__proto__": {"attack": true}, "save": {"a": 1}, "damage_dice": {"x": []}, "attack": true}');
    expect(parseRollConfig(raw)).toEqual({ attack: true });
    expect(({} as Record<string, unknown>).attack).toBeUndefined();
  });
  it.each([[[]], ['x'], [null], [{ attack: 'yes' }], [{ save: 'foo' }], [{ damage_dice: 5 }]])(
    'gives {} for %j',
    (raw) => {
      expect(parseRollConfig(raw)).toEqual({});
    },
  );
  it('keeps the six valid fields and drops others', () => {
    const full = {
      attack: true,
      save: 'cha',
      damage_dice: '1d6',
      damage_type: 'fire',
      per_slot_dice: '1d6',
      confirmed: true,
    };
    expect(parseRollConfig({ ...full, extra: 1 })).toEqual(full);
  });
});

describe('validateRollConfig', () => {
  const DMG = 'Damage must be a dice expression like 1d8.';
  const SLOT = 'Extra dice per level must be a dice expression like 1d6.';
  it.each([[{}], [{ damage_dice: '1d8' }], [{ damage_dice: '2d6+1', per_slot_dice: '1d6' }]])('accepts %j', (cfg) => {
    expect(validateRollConfig(cfg)).toBeNull();
  });
  it.each(['abc', '5', '1d8 # x'])('rejects damage_dice %j', (damage_dice) => {
    expect(validateRollConfig({ damage_dice })).toBe(DMG);
  });
  it.each(['-1d6', 'abc'])('rejects per_slot_dice %j', (per_slot_dice) => {
    expect(validateRollConfig({ per_slot_dice })).toBe(SLOT);
  });
  it('rejects a long damage type', () => {
    expect(validateRollConfig({ damage_type: 'x'.repeat(31) })).toBe('Damage type is too long (max 30 characters).');
    expect(validateRollConfig({ damage_type: 'x'.repeat(30) })).toBeNull();
  });
  it('reports the first failure in order', () => {
    expect(validateRollConfig({ damage_dice: 'abc', per_slot_dice: 'abc', damage_type: 'x'.repeat(31) })).toBe(DMG);
    expect(validateRollConfig({ per_slot_dice: 'abc', damage_type: 'x'.repeat(31) })).toBe(SLOT);
  });
});

describe('castDamageDice', () => {
  it.each([
    [{ damage_dice: '8d6', per_slot_dice: '1d6' }, 3, 5, '10d6'],
    [{ damage_dice: '4d4', per_slot_dice: '1d4' }, 2, 4, '6d4'],
    [{ damage_dice: '1d4+1' }, 1, 3, '1d4+1'],
    [{ damage_dice: '1d6+2', per_slot_dice: '1d8' }, 1, 3, '1d6+2d8+2'],
    [{ damage_dice: '8d6', per_slot_dice: '1d6' }, 3, 3, '8d6'],
    [{ damage_dice: '8d6', per_slot_dice: '1d6' }, 3, 1, '8d6'],
    [{ damage_dice: '8d6', per_slot_dice: 'abc' }, 3, 5, '8d6'],
    [{ damage_dice: '1d10', per_slot_dice: '1d10' }, 0, 0, '1d10'],
  ] as [RollConfig, number, number, string][])('%j spell %i slot %i', (cfg, spell, slot, expected) => {
    expect(castDamageDice(cfg, spell, slot)).toBe(expected);
  });
  it.each([
    [{ damage_dice: '-1d6', per_slot_dice: '1d6' }, 1, 3, '-1d6+2d6'],
    [{ damage_dice: '1d6-1d4', per_slot_dice: '1d4' }, 1, 2, '1d6-1d4+1d4'],
    [{ damage_dice: '2d20kh1', per_slot_dice: '1d20' }, 1, 2, '2d20kh1+1d20'],
    [{ damage_dice: '90d6', per_slot_dice: '1d6' }, 1, 20, '90d6'],
    [{ damage_dice: '1d6-1', per_slot_dice: '1d6' }, 1, 3, '3d6-1'],
    [{ damage_dice: '2d6+1d4', per_slot_dice: '1d4' }, 1, 2, '2d6+2d4'],
    [{ damage_dice: '1d8', per_slot_dice: '2d8' }, 1, 4, '7d8'],
  ] as [RollConfig, number, number, string][])('%j spell %i slot %i (edge)', (cfg, spell, slot, expected) => {
    expect(castDamageDice(cfg, spell, slot)).toBe(expected);
  });
  it('does not mutate the config', () => {
    const cfg = { damage_dice: '8d6', per_slot_dice: '1d6' };
    castDamageDice(cfg, 3, 5);
    expect(cfg).toEqual({ damage_dice: '8d6', per_slot_dice: '1d6' });
  });
  it('returns null without usable damage_dice', () => {
    expect(castDamageDice({ damage_dice: 'abc' }, 1, 3)).toBeNull();
    expect(castDamageDice({}, 1, 3)).toBeNull();
  });
});
