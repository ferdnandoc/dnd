import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { suggestSpellRolls } from './spells';

type SeedSpell = { slug: string; description: string | null; higher_levels: string | null };

const spells: SeedSpell[] = JSON.parse(
  readFileSync(join(__dirname, '../../supabase/seed-data/spells.json'), 'utf8'),
);

function seed(slug: string): SeedSpell {
  const spell = spells.find((s) => s.slug === slug);
  if (!spell) throw new Error(`missing spell ${slug}`);
  return spell;
}

describe('suggestSpellRolls fallbacks (R7)', () => {
  it('reads "Force damage equal to 4d12" (Arcane Sword)', () => {
    expect(suggestSpellRolls(seed('arcane-sword'))).toEqual({ attack: true, damage_dice: '4d12', damage_type: 'force' });
  });

  it('reads "3d8 damage of the chosen type" with the type left empty (Chromatic Orb)', () => {
    expect(suggestSpellRolls(seed('chromatic-orb'))).toEqual({ attack: true, damage_dice: '3d8', per_slot_dice: '1d8' });
  });

  it("reads \"damage of the spirit's type\" on a save spell (Conjure Elemental)", () => {
    expect(suggestSpellRolls(seed('conjure-elemental'))).toMatchObject({ save: 'dex', damage_dice: '8d8' });
  });

  it('accepts "for every slot level above" (Spiritual Weapon)', () => {
    expect(suggestSpellRolls(seed('spiritual-weapon'))).toEqual({
      attack: true,
      damage_dice: '1d8',
      damage_type: 'force',
      per_slot_dice: '1d8',
    });
  });

  it('refuses the chosen-type form without an attack or a save (a rider, not a roll)', () => {
    expect(
      suggestSpellRolls({
        description: 'The weapon deals an extra 1d4 damage of the chosen type when it hits.',
        higher_levels: null,
      }),
    ).toEqual({});
  });

  it('keeps only the save for spells that merely lower damage rolls (Ray of Enfeeblement)', () => {
    expect(suggestSpellRolls(seed('ray-of-enfeeblement'))).toEqual({ save: 'con' });
  });
});
