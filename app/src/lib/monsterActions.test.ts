import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { attackDamageTerms } from '@/lib/sheetRolls';
import { parseMonsterAction, parseMonsterActions, type MonsterAction } from '@/lib/monsterActions';

type RawMonster = Record<string, unknown> & { slug: string };
const ROOT = process.cwd();
const seed = JSON.parse(readFileSync(join(ROOT, 'supabase/seed-data/monsters.json'), 'utf8')) as RawMonster[];
const template = (JSON.parse(readFileSync(join(ROOT, '../docs/compendium-templates/monster.json'), 'utf8')) as RawMonster[])[0];
const LISTS = ['actions', 'bonus_actions', 'reactions', 'legendary_actions'] as const;

function seedAction(slug: string, name: string): MonsterAction {
  const monster = seed.find((m) => m.slug === slug);
  const raw = (monster?.actions as { name: string }[] | undefined)?.find((a) => a.name === name);
  const parsed = parseMonsterAction(raw);
  if (!parsed) throw new Error(`missing ${slug}/${name}`);
  return parsed;
}

function templateAction(name: string): MonsterAction {
  const raw = (template.actions as { name: string }[]).find((a) => a.name.startsWith(name));
  const parsed = parseMonsterAction(raw);
  if (!parsed) throw new Error(`missing template ${name}`);
  return parsed;
}

describe('parseMonsterAction (SRD 5.2 text)', () => {
  it('reads a melee attack with a conditional part', () => {
    expect(seedAction('goblin-warrior', 'Scimitar').parsed).toEqual({
      kind: 'attack',
      toHit: 4,
      damage: [
        { dice: '1d6+2', type: 'slashing', conditional: false },
        { dice: '1d4', type: 'slashing', conditional: true },
      ],
      source: 'text',
    });
  });

  it('reads a ranged attack', () => {
    const p = seedAction('goblin-warrior', 'Shortbow').parsed;
    expect(p.kind).toBe('attack');
    if (p.kind === 'attack') {
      expect(p.toHit).toBe(4);
      expect(p.damage[0]).toEqual({ dice: '1d6+2', type: 'piercing', conditional: false });
    }
  });

  it('reads two unconditional parts', () => {
    expect(seedAction('adult-red-dragon', 'Rend').parsed).toEqual({
      kind: 'attack',
      toHit: 14,
      damage: [
        { dice: '1d10+8', type: 'slashing', conditional: false },
        { dice: '2d4', type: 'fire', conditional: false },
      ],
      source: 'text',
    });
  });

  it('reads a save with half damage', () => {
    expect(seedAction('adult-red-dragon', 'Fire Breath').parsed).toEqual({
      kind: 'save',
      ability: 'dex',
      dc: 21,
      damage: [{ dice: '17d6', type: 'fire', conditional: false }],
      halfOnSuccess: true,
      source: 'text',
    });
  });

  it('keeps Spellcasting and Multiattack as text only', () => {
    expect(seedAction('adult-red-dragon', 'Spellcasting').parsed).toEqual({ kind: 'other' });
    expect(seedAction('adult-red-dragon', 'Multiattack').parsed).toEqual({ kind: 'other' });
  });

  it('reads a save without damage dice', () => {
    expect(seedAction('aboleth', 'Dominate Mind').parsed).toEqual({
      kind: 'save',
      ability: 'wis',
      dc: 16,
      damage: [],
      halfOnSuccess: false,
      source: 'text',
    });
  });

  it('reads fixed damage as a part with no dice', () => {
    expect(seedAction('awakened-shrub', 'Rake').parsed).toEqual({
      kind: 'attack',
      toHit: 1,
      damage: [{ dice: '1', type: 'slashing', conditional: false }],
      source: 'text',
    });
  });

  it('does not read the number of a dice match as fixed damage', () => {
    const p = parseMonsterAction({ name: 'Bite', desc: 'Melee Attack Roll: +4, reach 5 ft. Hit: 7 (2d6) piercing damage plus 3 (1d6) fire damage. Hit: 2d6 + 3 slashing damage.' })!.parsed;
    expect(p.kind === 'attack' && p.damage.map((d) => d.dice)).toEqual(['2d6', '1d6', '2d6+3']);
  });

  it('reads fixed damage next to dice damage', () => {
    const p = parseMonsterAction({ name: 'Sting', desc: 'Melee Attack Roll: +2, reach 5 ft. Hit: 1 piercing damage plus 4 (1d8) poison damage.' })!.parsed;
    expect(p.kind === 'attack' && p.damage).toEqual([
      { dice: '1', type: 'piercing', conditional: false },
      { dice: '1d8', type: 'poison', conditional: false },
    ]);
  });
});

describe('parseMonsterAction (structured fields)', () => {
  it('prefers fields for an attack', () => {
    expect(templateAction('Scimitar').parsed).toEqual({
      kind: 'attack',
      toHit: 4,
      damage: [{ dice: '1d6+2', type: 'slashing', conditional: false }],
      source: 'fields',
    });
  });

  it('prefers fields for a save', () => {
    expect(templateAction('Exemplo de salvaguarda').parsed).toEqual({
      kind: 'save',
      ability: 'dex',
      dc: 12,
      damage: [{ dice: '2d6', type: 'fire', conditional: false }],
      halfOnSuccess: true,
      source: 'fields',
    });
  });

  it('falls back to text when fields are invalid', () => {
    const a = parseMonsterAction({
      name: 'X',
      desc: 'Melee Attack Roll: +7, reach 5 ft. 5 (1d6 + 2) Slashing damage',
      kind: 'attack',
      attack_bonus: '4',
      damage: [{ dice: '1d6+2', type: 'slashing' }],
    });
    expect(a?.parsed).toEqual({
      kind: 'attack',
      toHit: 7,
      damage: [{ dice: '1d6+2', type: 'slashing', conditional: false }],
      source: 'text',
    });
  });

  it('drops structured damage that damageTerms refuses but keeps the attack', () => {
    const a = parseMonsterAction({
      name: 'X',
      desc: 'x',
      kind: 'attack',
      attack_bonus: 3,
      damage: [{ dice: 'abc', type: 'fire' }, { dice: '1d8', type: 'fire' }],
    });
    expect(a?.parsed).toEqual({
      kind: 'attack',
      toHit: 3,
      damage: [{ dice: '1d8', type: 'fire', conditional: false }],
      source: 'fields',
    });
  });

  it('treats on_success other than half as no half damage', () => {
    const a = parseMonsterAction({
      name: 'X',
      desc: 'x',
      kind: 'save',
      save_ability: 'con',
      save_dc: 11,
      damage: [{ dice: '1d6', type: 'poison' }],
      on_success: 'none',
    });
    expect(a?.parsed).toMatchObject({ kind: 'save', ability: 'con', dc: 11, halfOnSuccess: false });
  });
});

describe('parseMonsterAction (old format)', () => {
  it('reads an old attack', () => {
    const a = parseMonsterAction({
      name: 'Bite',
      desc: 'Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 7 (1d8 + 3) piercing damage.',
    });
    expect(a?.parsed).toEqual({
      kind: 'attack',
      toHit: 5,
      damage: [{ dice: '1d8+3', type: 'piercing', conditional: false }],
      source: 'text',
    });
  });

  it('reads an old save', () => {
    const a = parseMonsterAction({
      name: 'Cloud',
      desc: 'Each creature must succeed on a DC 13 Constitution saving throw, taking 10 (3d6) poison damage on a failed save, or half as much damage on a successful one.',
    });
    expect(a?.parsed).toEqual({
      kind: 'save',
      ability: 'con',
      dc: 13,
      damage: [{ dice: '3d6', type: 'poison', conditional: false }],
      halfOnSuccess: true,
      source: 'text',
    });
  });

  it('does not treat spell attack bonus as an attack', () => {
    const a = parseMonsterAction({ name: 'Spellcasting', desc: 'spell save DC 13, +5 to hit with spell attacks' });
    expect(a?.parsed).toEqual({ kind: 'other' });
  });

  it('lets the attack win over a save in the same text', () => {
    const a = parseMonsterAction({
      name: 'Sting',
      desc: 'Melee Attack Roll: +6, reach 5 ft. 5 (1d4 + 3) Piercing damage. Constitution Saving Throw: DC 12. Failure: 9 (2d8) Poison damage.',
    });
    expect(a?.parsed.kind).toBe('attack');
  });
});

describe('invalid input', () => {
  it('returns null or an empty list', () => {
    expect(parseMonsterAction(null)).toBeNull();
    expect(parseMonsterAction({ name: 1 })).toBeNull();
    expect(parseMonsterAction({ name: 'a' })).toBeNull();
    expect(parseMonsterActions('x')).toEqual([]);
    expect(parseMonsterActions([null, { name: 'a', desc: 'b' }, 3])).toHaveLength(1);
  });
});

describe('seed monsters', () => {
  const all: { slug: string; list: string; raw: { name: string; desc: string }; parsed: MonsterAction }[] = [];
  it('never throws and keeps every well formed action', () => {
    let rawCount = 0;
    for (const m of seed) {
      for (const list of LISTS) {
        const raw = m[list];
        if (raw === undefined) continue;
        expect(Array.isArray(raw)).toBe(true);
        for (const a of raw as { name: string; desc: string }[]) {
          rawCount += 1;
          const parsed = parseMonsterAction(a);
          expect(parsed, `${m.slug}/${a.name}`).not.toBeNull();
          all.push({ slug: m.slug, list, raw: a, parsed: parsed! });
        }
        expect(parseMonsterActions(raw)).toHaveLength((raw as unknown[]).length);
      }
    }
    expect(seed).toHaveLength(331);
    expect(rawCount).toBe(all.length);
    expect(rawCount).toBeGreaterThan(0);
  });

  it('agrees with the text patterns', () => {
    for (const { slug, raw, parsed } of all) {
      const where = `${slug}/${raw.name}`;
      const atk = /Attack Roll:\s*([+-]\d+)/.exec(raw.desc);
      const save = /Saving Throw:\s*DC\s*(\d+)/.exec(raw.desc);
      if (atk) {
        expect(parsed.parsed.kind, where).toBe('attack');
        if (parsed.parsed.kind === 'attack') expect(parsed.parsed.toHit, where).toBe(Number(atk[1]));
      } else if (save) {
        expect(parsed.parsed.kind, where).toBe('save');
        if (parsed.parsed.kind === 'save') expect(parsed.parsed.dc, where).toBe(Number(save[1]));
      }
      if (/to hit with spell attacks/i.test(raw.desc) && !/Attack Roll/.test(raw.desc)) {
        expect(parsed.parsed.kind, where).not.toBe('attack');
      }
    }
  });

  it('only suggests dice or fixed amounts that the roller accepts', () => {
    for (const { slug, raw, parsed } of all) {
      if (parsed.parsed.kind === 'other') continue;
      for (const part of parsed.parsed.damage) {
        expect(attackDamageTerms(part.dice, 0), `${slug}/${raw.name} ${part.dice}`).not.toBeNull();
        expect(part.type).toBe(part.type.toLowerCase());
      }
    }
  });

  it('reports how many actions are rollable', () => {
    const count = { attack: 0, save: 0, other: 0 };
    for (const { parsed } of all) count[parsed.parsed.kind] += 1;
    let withDamage = 0;
    let parts = 0;
    for (const { parsed } of all) {
      if (parsed.parsed.kind !== 'other' && parsed.parsed.damage.length > 0) withDamage += 1;
      if (parsed.parsed.kind !== 'other') parts += parsed.parsed.damage.length;
    }
    console.info(
      `seed actions: total ${all.length}, attack ${count.attack}, save ${count.save}, other ${count.other}, with damage buttons ${withDamage}, damage parts ${parts}`,
    );
    expect(count.attack + count.save + count.other).toBe(all.length);
  });
});
