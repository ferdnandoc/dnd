import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyHeal, castHealDice, parseMonsterHealing, suggestHealing, validateHealFields } from './healing';
import { cleanActionText } from './monsterActionText';

type Spell = { slug: string; description: string | null; higher_levels: string | null };
const spells: Spell[] = JSON.parse(readFileSync(join(__dirname, '../../supabase/seed-data/spells.json'), 'utf8'));
const monsters: { slug: string; [k: string]: unknown }[] = JSON.parse(
  readFileSync(join(__dirname, '../../supabase/seed-data/monsters.json'), 'utf8'),
);
const spell = (slug: string) => {
  const s = spells.find((x) => x.slug === slug);
  if (!s) throw new Error(slug);
  return s;
};
const action = (slug: string, key: string, name: string) => {
  const list = monsters.find((m) => m.slug === slug)?.[key] as { name: string; desc: string }[];
  return cleanActionText(list.find((a) => a.name === name)!.desc);
};

describe('suggestHealing on real spells', () => {
  const cases: [string, object][] = [
    ['cure-wounds', { heal_dice: '2d8', heal_add_modifier: true, heal_per_slot: '2d8' }],
    ['healing-word', { heal_dice: '2d4', heal_add_modifier: true, heal_per_slot: '2d4' }],
    ['mass-cure-wounds', { heal_dice: '5d8', heal_add_modifier: true, heal_per_slot: '1d8', heal_targets: 6 }],
    ['mass-healing-word', { heal_dice: '2d4', heal_add_modifier: true, heal_per_slot: '1d4', heal_targets: 6 }],
    ['prayer-of-healing', { heal_dice: '2d8', heal_per_slot: '1d8', heal_targets: 5 }],
    ['regenerate', { heal_dice: '4d8+15' }],
    ['false-life', { heal_dice: '2d4+4', heal_temp: true, heal_per_slot: '5' }],
    ['heroes-feast', {}],
    ['heal', {}],
    ['vampiric-touch', {}],
    ['fireball', {}],
  ];
  it.each(cases)('%s', (slug, expected) => {
    expect(suggestHealing(spell(slug))).toEqual(expected);
  });
});

describe('castHealDice', () => {
  it('adds the modifier and scales by slot', () => {
    const cfg = suggestHealing(spell('cure-wounds'));
    expect(castHealDice(cfg, 1, 1, 3)).toBe('2d8+3');
    expect(castHealDice(cfg, 1, 3, 3)).toBe('6d8+3');
    expect(castHealDice(cfg, 1, 1, -1)).toBe('2d8-1');
  });
  it('scales temporary hit points by a flat number', () => {
    const cfg = suggestHealing(spell('false-life'));
    expect(castHealDice(cfg, 1, 3, 0)).toBe('2d4+14');
  });
  it('folds a flat modifier into the constant', () => {
    expect(castHealDice({ heal_dice: '4d8+15', heal_add_modifier: true }, 7, 7, 2)).toBe('4d8+17');
  });
  it('returns null without dice or with a broken config', () => {
    expect(castHealDice({}, 1, 1, 0)).toBeNull();
    expect(castHealDice({ heal_dice: 'banana' }, 1, 1, 0)).toBeNull();
    expect(castHealDice({ heal_dice: '2d8', heal_per_slot: 'x' }, 1, 2, 0)).toBeNull();
  });
  it('validates', () => {
    expect(validateHealFields({ heal_dice: '5' })).not.toBeNull();
    expect(validateHealFields({ heal_dice: '2d8', heal_per_slot: '1d8', heal_targets: 6 })).toBeNull();
    expect(validateHealFields({ heal_targets: 0 })).not.toBeNull();
  });
});

describe('parseMonsterHealing on real actions', () => {
  it('Psychic Drain (aboleth) regains hit points, conditional', () => {
    expect(parseMonsterHealing(action('aboleth', 'legendary_actions', 'Psychic Drain'))).toEqual({
      kind: 'hp', dice: '1d10', selfOnly: true, conditional: true,
    });
  });
  it('War Cry (frost giant) gives temporary hit points', () => {
    expect(parseMonsterHealing(action('frost-giant', 'bonus_actions', 'War Cry'))).toEqual({
      kind: 'temp', dice: '2d10+5', selfOnly: false, conditional: false,
    });
  });
  it('Shimmering Shield (unicorn)', () => {
    expect(parseMonsterHealing(action('unicorn', 'legendary_actions', 'Shimmering Shield'))).toMatchObject({ kind: 'temp', dice: '3d6' });
  });
  it('ignores restrictions and full restores', () => {
    expect(parseMonsterHealing("the target can't regain Hit Points while Poisoned")).toBeNull();
    expect(parseMonsterHealing('it regains all its Hit Points.')).toBeNull();
    expect(parseMonsterHealing('Its Hit Point maximum increases by 2d10 and it gains 5 (1d10) Hit Points.')).toBeNull();
  });
  it('finds the expected actions in the whole bestiary', () => {
    const found: string[] = [];
    for (const m of monsters) {
      for (const key of ['actions', 'bonus_actions', 'reactions', 'legendary_actions']) {
        for (const a of (m[key] as { name: string; desc: string }[] | null) ?? []) {
          if (parseMonsterHealing(cleanActionText(a.desc))) found.push(`${m.slug}:${a.name}`);
        }
      }
    }
    expect(found).toEqual(expect.arrayContaining(['aboleth:Psychic Drain', 'frost-giant:War Cry', 'unicorn:Shimmering Shield']));
  });
});

describe('applyHeal', () => {
  const s = { hp: 5, max: 20, temp: 3 };
  it('stops at the maximum', () => {
    expect(applyHeal(s, 100, 'hp')).toMatchObject({ hp: 20, healed: 15 });
  });
  it('never lowers a creature above its maximum', () => {
    expect(applyHeal({ hp: 25, max: 20, temp: 0 }, 5, 'hp')).toMatchObject({ hp: 25, healed: 0 });
  });
  it('temporary hit points keep the larger, they do not add up', () => {
    expect(applyHeal(s, 2, 'temp')).toMatchObject({ temp: 3, tempGained: 0 });
    expect(applyHeal(s, 8, 'temp')).toMatchObject({ temp: 8, tempGained: 5, hp: 5 });
  });
  it('does not revive the dead without the rule', () => {
    expect(applyHeal({ hp: 0, max: 20, temp: 0 }, 9, 'hp', { dead: true })).toMatchObject({ hp: 0, blocked: 'dead' });
    expect(applyHeal({ hp: 0, max: 20, temp: 0 }, 9, 'hp', { dead: true, revive: true })).toMatchObject({ hp: 9, revived: true });
  });
  it('healing a creature that is only down brings it up', () => {
    expect(applyHeal({ hp: 0, max: 20, temp: 0 }, 4, 'hp')).toMatchObject({ hp: 4, revived: true, blocked: null });
  });
});
