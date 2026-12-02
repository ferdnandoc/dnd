import { describe, expect, it } from 'vitest';
import type { CompendiumItemInput } from '@/lib/inventory';
import { buildPrintSheet, type PrintCharacter, type PrintSource } from './sheetPrint';

const character: PrintCharacter = {
  name: 'Brenna',
  level: 5,
  str_score: 16,
  dex_score: 14,
  con_score: 14,
  int_score: 10,
  wis_score: 12,
  cha_score: 8,
  saving_throw_proficiencies: ['str', 'con'],
  skill_proficiencies: { athletics: 'proficient', stealth: 'expertise' },
  initiative_bonus: 1,
  proficiency_bonus_adjust: 0,
  spellcasting_ability: null,
  spell_save_dc_adjust: 0,
  spell_attack_adjust: 0,
  roll_adjustments: {},
  attacks: [{ name: 'Fist', ability: 'str', proficient: true, attack_adjust: 0, damage_dice: '1d4', damage_ability: true, damage_adjust: 0, damage_type: 'bludgeoning' }],
  race: 'Dwarf',
  class: 'Fighter',
  background: 'Soldier',
  alignment: 'Lawful Good',
  hit_points_max: 44,
  hit_points_current: 30,
  speed: 25,
  hit_dice: '5d10',
  armor_class_adjust: 1,
  proficiencies_languages: 'Common, Dwarvish',
  personality_traits: 'Stubborn',
  ideals: '',
  bonds: '',
  flaws: '',
  equipment: 'Gold: 10 gp',
  features_traits: 'Second Wind',
};

const info = new Map<string, CompendiumItemInput>([
  [
    'chain-mail',
    { slug: 'chain-mail', name: 'Chain Mail', category: 'armor', requires_attunement: false, weight_lb: 55, weapon_detail: null, armor_detail: { category: 'heavy', ac_base: 16, ac_add_dexmod: false, ac_cap_dexmod: null } },
  ],
  [
    'shield',
    { slug: 'shield', name: 'Shield', category: 'shield', requires_attunement: false, weight_lb: 6, weapon_detail: null, armor_detail: null },
  ],
  [
    'longsword',
    { slug: 'longsword', name: 'Longsword', category: 'weapon', requires_attunement: false, weight_lb: 3, weapon_detail: { damage_dice: '1d8', damage_type: 'slashing', properties: ['Versatile'] }, armor_detail: null },
  ],
]);

const item = (item_slug: string | null, over: Partial<PrintSource['items'][number]> = {}): PrintSource['items'][number] => ({
  id: `i-${item_slug ?? over.custom_name}`,
  item_slug,
  custom_name: null,
  quantity: 1,
  equipped: true,
  attuned: false,
  proficient: true,
  bonus: 0,
  created_at: '2026-01-01',
  ...over,
});

const source = (over: Partial<PrintSource> = {}): PrintSource => ({
  character,
  items: [item('chain-mail'), item('shield'), item('longsword'), item(null, { custom_name: 'Lucky coin', equipped: false, quantity: 3 })],
  itemInfo: info,
  spells: [],
  spellInfo: new Map(),
  slots: [],
  ...over,
});

describe('buildPrintSheet', () => {
  const sheet = buildPrintSheet(source());

  it('writes the header', () => {
    expect(sheet.name).toBe('Brenna');
    expect(sheet.subtitle).toBe('Level 5 - Fighter - Dwarf - Soldier');
    expect(sheet.alignment).toBe('Lawful Good');
  });

  it('adds up the armor class from the worn armor, shield and the adjustment', () => {
    expect(sheet.combat.armorClass).toBe(16 + 2 + 1);
  });

  it('computes abilities, saves, skills and passive perception', () => {
    expect(sheet.abilities[0]).toMatchObject({ label: 'Strength', score: 16, modifier: '+3' });
    expect(sheet.saves[0]).toMatchObject({ label: 'Strength', bonus: '+6', proficient: true }); // 3 + prof 3
    expect(sheet.saves[3]).toMatchObject({ label: 'Intelligence', bonus: '+0', proficient: false });
    expect(sheet.skills.find((s) => s.label === 'Athletics')).toMatchObject({ bonus: '+6', proficiency: 'proficient' });
    expect(sheet.skills.find((s) => s.label === 'Stealth')).toMatchObject({ bonus: '+8', proficiency: 'expertise' }); // 2 + 6
    expect(sheet.combat).toMatchObject({ proficiencyBonus: '+3', initiative: '+3', passivePerception: 11, hpCurrent: 30, speed: 25 });
  });

  it('lists equipped weapons and custom attacks with to hit and damage', () => {
    expect(sheet.attacks).toEqual([
      { name: 'Longsword', toHit: '+6', damage: '1d8+3 slashing' },
      { name: 'Fist', toHit: '+6', damage: '1d4+3 bludgeoning' },
    ]);
  });

  it('lists the inventory with quantities, including custom items', () => {
    expect(sheet.inventory).toContainEqual({ name: 'Lucky coin', quantity: 3, equipped: false });
    expect(sheet.inventory.find((i) => i.name === 'Chain Mail')?.equipped).toBe(true);
  });

  it('has no spellcasting block for a non caster and prints the texts as they are', () => {
    expect(sheet.spellcasting).toBeNull();
    expect(sheet.texts).toMatchObject({ personality: 'Stubborn', proficiencies: 'Common, Dwarvish', features: 'Second Wind' });
  });
});

describe('buildPrintSheet spellcasting', () => {
  const caster = source({
    character: { ...character, class: 'Wizard', level: 3, spellcasting_ability: 'int', int_score: 16 },
    items: [],
    spells: [
      { spell_slug: 'shield', prepared: true },
      { spell_slug: 'fire-bolt', prepared: true },
      { spell_slug: 'identify', prepared: false },
      { spell_slug: 'unknown-spell', prepared: true },
      { spell_slug: 'fireball', prepared: true },
    ],
    spellInfo: new Map([
      ['shield', { name: 'Shield', level: 1 }],
      ['fire-bolt', { name: 'Fire Bolt', level: 0 }],
      ['identify', { name: 'Identify', level: 1, ritual: true }],
      ['fireball', { name: 'Fireball', level: 3 }],
    ]),
    slots: [
      { level: 3, max: 2, used: 1 },
      { level: 1, max: 4, used: 0 },
    ],
  });
  const sheet = buildPrintSheet(caster);

  it('computes the save DC and attack bonus', () => {
    expect(sheet.spellcasting).toMatchObject({ abilityLabel: 'Intelligence', saveDc: 8 + 2 + 3, attackBonus: '+5' });
  });
  it('groups spells by level, cantrips apart, sorted, keeping slugs of unknown spells', () => {
    expect(sheet.spellcasting?.cantrips).toEqual(['Fire Bolt']);
    expect(sheet.spellcasting?.byLevel.map((l) => l.level)).toEqual([1, 3]);
    const lvl1 = sheet.spellcasting?.byLevel[0].spells.map((s) => s.name);
    expect(lvl1).toEqual(['Identify', 'Shield', 'unknown-spell']);
    expect(sheet.spellcasting?.byLevel[0].spells[0]).toMatchObject({ prepared: false, tags: 'R' });
  });
  it('sorts slots by level', () => {
    expect(sheet.spellcasting?.slots.map((s) => s.level)).toEqual([1, 3]);
  });
});
