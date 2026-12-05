import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseMonsterActions } from '@/lib/monsterActions';
import { isMultiattackName, normalizeAttackName, planMultiattack } from '@/lib/multiattack';

function attack(name: string) {
  return { name, desc: 'Melee Attack Roll: +5, reach 5 ft. Hit: 7 (1d8 + 3) Slashing damage.' };
}

function plan(desc: string, names: string[], extra: unknown[] = []) {
  const actions = parseMonsterActions([...names.map(attack), ...extra]);
  return planMultiattack({ desc }, actions);
}

const seq = (p: ReturnType<typeof plan>, i = 0) => p.options[i].steps.map((s) => s.choices.join('/'));

describe('planMultiattack', () => {
  it('expands three identical attacks (5.5e wording)', () => {
    const p = plan('The dragon makes three Rend attacks.', ['Rend', 'Breath Weapon']);
    expect(p.warnings).toEqual([]);
    expect(p.options).toHaveLength(1);
    expect(seq(p)).toEqual(['Rend', 'Rend', 'Rend']);
    expect(p.options[0].label).toBe('3 x Rend');
  });

  it('reads digits as well as number words', () => {
    expect(seq(plan('The ogre makes 2 Slam attacks.', ['Slam']))).toEqual(['Slam', 'Slam']);
  });

  it('reads two different names in the old format, in order, matching plurals', () => {
    const p = plan('The dragon makes three attacks: one with its bite and two with its claws.', ['Bite', 'Claw', 'Tail']);
    expect(p.warnings).toEqual([]);
    expect(seq(p)).toEqual(['Bite', 'Claw', 'Claw']);
  });

  it('reads two names in the new format', () => {
    const p = plan('The pit fiend makes one Bite attack, two Devilish Claw attacks, and one Fiery Mace attack.', ['Bite', 'Devilish Claw', 'Fiery Mace']);
    expect(seq(p)).toEqual(['Bite', 'Devilish Claw', 'Devilish Claw', 'Fiery Mace']);
  });

  it('offers a whole-sequence "or" as separate options', () => {
    const p = plan('The medusa makes two Claw attacks and one Snake Hair attack, or it makes three Poison Ray attacks.', ['Claw', 'Snake Hair', 'Poison Ray']);
    expect(p.options.map((o) => o.steps.map((s) => s.choices[0]))).toEqual([
      ['Claw', 'Claw', 'Snake Hair'],
      ['Poison Ray', 'Poison Ray', 'Poison Ray'],
    ]);
  });

  it('turns "or" inside one attack into a choice for the GM', () => {
    const p = plan('The dryad makes one Vine Lash or Thorn Burst attack, and it can use Spellcasting to cast Charm Monster.', ['Vine Lash', 'Thorn Burst']);
    expect(p.options).toHaveLength(1);
    expect(p.options[0].steps).toEqual([{ choices: ['Vine Lash', 'Thorn Burst'] }]);
    expect(p.warnings.some((w) => w.includes('Not automated'))).toBe(true);
  });

  it('turns "in any combination" into one choice per attack', () => {
    const p = plan('The goblin makes two attacks, using Scimitar or Shortbow in any combination.', ['Scimitar', 'Shortbow']);
    expect(p.options[0].steps).toEqual([{ choices: ['Scimitar', 'Shortbow'] }, { choices: ['Scimitar', 'Shortbow'] }]);
  });

  it('does not guess when a name does not match', () => {
    const p = plan('The dragon makes three attacks: one with its bite and two with its claws.', ['Bite', 'Tail']);
    expect(p.options).toEqual([]);
    expect(p.warnings).toContain('No action named "claws" on this monster.');
  });

  it('does not guess for generic "melee attacks"', () => {
    const p = plan('The knight makes two melee attacks.', ['Greatsword']);
    expect(p.options).toEqual([]);
    expect(p.warnings.length).toBeGreaterThan(0);
  });

  it('refuses a count mismatch between header and list', () => {
    const p = plan('The beast makes three attacks: one with its bite and one with its claw.', ['Bite', 'Claw']);
    expect(p.options).toEqual([]);
    expect(p.warnings[0]).toMatch(/says 3 attacks but lists 2/);
  });

  it('refuses a named action that is not an attack roll', () => {
    const p = plan('The drake makes two Bite attacks.', [], [
      { name: 'Bite', desc: 'Dexterity Saving Throw: DC 12. Failure: 5 (1d10) Fire damage.' },
    ]);
    expect(p.options).toEqual([]);
    expect(p.warnings[0]).toMatch(/not read as an attack roll/);
  });

  it('keeps the attacks and warns about non-attack steps', () => {
    const p = plan('The roper makes two Tentacle attacks, uses Reel, and makes two Bite attacks.', ['Tentacle', 'Bite']);
    expect(seq(p)).toEqual(['Tentacle', 'Tentacle', 'Bite', 'Bite']);
    expect(p.warnings).toEqual(['Not automated: "uses Reel".']);
  });

  it('ignores a replacement sentence', () => {
    const p = plan('The dragon makes three Rend attacks. It can replace one attack with a use of Spellcasting.', ['Rend']);
    expect(seq(p)).toEqual(['Rend', 'Rend', 'Rend']);
  });

  it('reports text without attacks', () => {
    expect(plan('The lich can cast spells.', ['Touch']).options).toEqual([]);
  });
});

describe('helpers', () => {
  it('normalizes names', () => {
    expect(normalizeAttackName('its Claws')).toBe('claw');
    expect(normalizeAttackName('Claws (Hybrid Form Only)')).toBe('claw');
    expect(normalizeAttackName('Pincer')).toBe('pincer');
  });
  it('detects the Multiattack action', () => {
    expect(isMultiattackName('Multiattack')).toBe(true);
    expect(isMultiattackName('Bite')).toBe(false);
  });
});

describe('seed corpus', () => {
  const seed = JSON.parse(readFileSync(join(process.cwd(), 'supabase/seed-data/monsters.json'), 'utf8')) as {
    actions?: { name: string; desc: string }[];
  }[];

  it('never returns an option whose steps are not real attack actions', () => {
    let withOption = 0;
    for (const m of seed) {
      const actions = parseMonsterActions(m.actions);
      const ma = actions.find((a) => isMultiattackName(a.name));
      if (!ma) continue;
      const p = planMultiattack(ma, actions);
      if (p.options.length > 0) withOption++;
      for (const o of p.options) {
        for (const s of o.steps) {
          for (const c of s.choices) expect(actions.find((a) => a.name === c)?.parsed.kind).toBe('attack');
        }
      }
    }
    expect(withOption).toBeGreaterThan(100);
  });
});
