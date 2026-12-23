import { describe, expect, it } from 'vitest';
import { buildActionRows, filterActionRows, weaponRange, type SpellInput } from './actionRows';
import { computeSheet, type SheetInput } from './sheet';

const base: SheetInput = {
  name: 'T', level: 5, str_score: 16, dex_score: 14, con_score: 10, int_score: 10, wis_score: 10, cha_score: 10,
  saving_throw_proficiencies: [], skill_proficiencies: {}, initiative_bonus: 0, proficiency_bonus_adjust: 0,
  spellcasting_ability: 'wis', spell_save_dc_adjust: 0, spell_attack_adjust: 0, roll_adjustments: {},
  attacks: [{ name: 'Club', ability: 'str', proficient: true, damage_dice: '1d6', damage_type: 'bludgeoning' }, { name: 'Nap', damage_dice: '' }],
};
const sheet = computeSheet(base);
const c = (total: number) => ({ total, parts: [{ label: 'x', value: total }] });
const weapon = { id: 'w1', name: 'Longbow', toHit: c(6), damageDice: '1d8', damageBonus: c(2), damageType: 'piercing', properties: ['Ammunition (range 150/600)', 'Heavy'] };
const spell = (id: string, name: string, time: string, cfg: SpellInput['roll_config'], level = 1): SpellInput => ({
  id, roll_config: cfg,
  spell: { name, level, casting_time: time, range_text: '60 feet', concentration: false, ritual: false },
});
const spells: SpellInput[] = [
  spell('s1', 'Guiding Bolt', '1 action', { attack: true, damage_dice: '4d6', damage_type: 'radiant' }),
  spell('s2', 'Spiritual Weapon', '1 bonus action', { attack: true, damage_dice: '1d8', damage_type: 'force' }),
  spell('s3', 'Shield', '1 reaction', {}),
  spell('s4', 'Sacred Flame', '1 action', { save: 'dex', damage_dice: '1d8', damage_type: 'radiant' }, 0),
  { id: 's5', roll_config: { attack: true }, spell: null },
];
const rows = buildActionRows({ attacks: sheet.attacks, weapons: [weapon], spells, spellcasting: sheet.spellcasting });

describe('buildActionRows', () => {
  it('lists sheet attacks, weapons, then attack or damaging spells', () => {
    expect(rows.map((r) => r.name)).toEqual(['Club', 'Nap', 'Longbow', 'Guiding Bolt', 'Spiritual Weapon', 'Sacred Flame']);
  });
  it('keeps the existing roll keys and labels', () => {
    expect(rows[0].hit).toMatchObject({ key: 'attack.0.hit', label: 'Club attack', bonus: 6 });
    expect(rows[0].damage).toMatchObject({ key: 'attack.0.damage', label: 'Club damage (bludgeoning)', dice: '1d6', bonus: 3, text: '1d6+3' });
    expect(rows[2].hit).toMatchObject({ key: 'weapon.w1.hit', label: 'Longbow attack' });
    expect(rows[2].damage?.key).toBe('weapon.w1.damage');
    expect(rows[3].hit).toMatchObject({ key: 'spell.s1.hit', label: 'Guiding Bolt attack', bonus: sheet.spellcasting!.attack.total });
    expect(rows[3].damage).toMatchObject({ key: 'spell.s1.damage', label: 'Guiding Bolt damage (radiant)', dice: '4d6', bonus: 0, text: '4d6' });
  });
  it('has no damage cell without dice', () => expect(rows[1].damage).toBeNull());
  it('shows a DC for save spells and no hit roll', () => {
    expect(rows[5].hit).toBeNull();
    expect(rows[5].dc).toBe(`DC ${sheet.spellcasting!.saveDc.total} Dexterity`);
  });
  it('shows the cantrip dice of the character level, and leaves other spells alone', () => {
    const at = (characterLevel: number) => {
      const scaled = [spell('c', 'Fire Bolt', 'action', { attack: true, damage_dice: '1d10', cantrip_scale: true }, 0), spells[0]];
      return buildActionRows({ attacks: [], weapons: [], spells: scaled, spellcasting: sheet.spellcasting, characterLevel }).map((r) => r.damage?.text);
    };
    expect(at(1)).toEqual(['1d10', '4d6']);
    expect(at(5)).toEqual(['2d10', '4d6']);
  });
  it('skips utility spells and spells still loading', () => {
    expect(rows.some((r) => r.name === 'Shield')).toBe(false);
    expect(rows).toHaveLength(6);
  });
  it('drops spell attacks when there is no spellcasting ability', () => {
    const none = buildActionRows({ attacks: [], weapons: [], spells: [spells[0]], spellcasting: null });
    expect(none[0].hit).toBeNull();
    expect(none[0].damage).not.toBeNull();
  });
  it('reads weapon range from properties', () => {
    expect(weaponRange(['Ammunition (range 150/600)'])).toBe('150/600 ft');
    expect(weaponRange(['Thrown (range 20/60)', 'Light'])).toBe('20/60 ft');
    expect(weaponRange(['Reach'])).toBe('10 ft');
    expect(weaponRange(undefined)).toBe('5 ft');
  });
});

describe('filterActionRows', () => {
  it('all returns every row', () => expect(filterActionRows(rows, 'all')).toHaveLength(6));
  it('Attack is sheet attacks and weapons', () =>
    expect(filterActionRows(rows, 'attack').map((r) => r.name)).toEqual(['Club', 'Nap', 'Longbow']));
  it('splits spells by casting time', () => {
    expect(filterActionRows(rows, 'action').map((r) => r.name)).toEqual(['Guiding Bolt', 'Sacred Flame']);
    expect(filterActionRows(rows, 'bonus').map((r) => r.name)).toEqual(['Spiritual Weapon']);
    expect(filterActionRows(rows, 'reaction')).toEqual([]);
  });
});
