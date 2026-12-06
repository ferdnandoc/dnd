import { describe, expect, it } from 'vitest';
import { damageWithExtras, extraLabel, extrasReason, type ExtraDamage } from './extraDamage';

const sneak: ExtraDamage = { key: 'extra.1', name: 'Sneak Attack', dice: '3d6', type: 'Piercing', bonus: 0 };
const smite: ExtraDamage = { key: 'extra.2', name: 'Divine Smite', dice: '2d8', type: 'radiant', bonus: 0 };
const base = [{ type: 'piercing', dice: '1d6', bonus: 4 }];

describe('damageWithExtras', () => {
  it('keeps the weapon alone when nothing is picked', () => {
    expect(damageWithExtras(base, [sneak, smite], new Set())).toEqual(base);
  });
  it('adds only the picked extras, after the weapon, with a lowercase type', () => {
    expect(damageWithExtras(base, [sneak, smite], new Set(['extra.1']))).toEqual([...base, { type: 'piercing', dice: '3d6', bonus: 0 }]);
    expect(damageWithExtras(base, [sneak, smite], new Set(['extra.1', 'extra.2']))).toHaveLength(3);
  });
  it('ignores an unknown key and an extra with no dice', () => {
    expect(damageWithExtras(base, [{ ...sneak, dice: ' ' }], new Set(['extra.1', 'nope']))).toEqual(base);
  });
  it('does not change the list it was given', () => {
    const copy = [...base];
    damageWithExtras(base, [sneak], new Set(['extra.1']));
    expect(base).toEqual(copy);
  });
});

describe('labels', () => {
  it('writes the button text', () => {
    expect(extraLabel(sneak)).toBe('Sneak Attack 3d6 piercing');
    expect(extraLabel({ ...smite, bonus: 2 })).toBe('Divine Smite 2d8+2 radiant');
  });
  it('writes the card line only when something was added', () => {
    expect(extrasReason([sneak, smite], new Set())).toBeNull();
    expect(extrasReason([sneak, smite], new Set(['extra.1', 'extra.2']))).toBe('Plus Sneak Attack, Divine Smite');
  });
});
