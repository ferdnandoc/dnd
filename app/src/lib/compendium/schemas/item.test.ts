import { describe, expect, it } from 'vitest'
import { COMPENDIUM_EXAMPLE } from '@/lib/compendium'
import { itemSchema } from './item'

const ok = (v: unknown) => itemSchema.safeParse(v).success

describe('itemSchema', () => {
  it('accepts a minimal record', () => {
    expect(ok({ name: 'Rope' })).toBe(true)
  })
  it('accepts COMPENDIUM_EXAMPLE', () => {
    expect(ok(COMPENDIUM_EXAMPLE.item)).toBe(true)
  })
  it('rejects unknown keys', () => {
    expect(ok({ name: 'X', foo: 1 })).toBe(false)
  })
  it('uses hyphenated rarities', () => {
    expect(ok({ name: 'X', rarity: 'very-rare' })).toBe(true)
    expect(ok({ name: 'X', rarity: 'very rare' })).toBe(false)
    expect(ok({ name: 'X', rarity: null })).toBe(true)
  })
  it('rejects weapon_detail with a bad damage die', () => {
    expect(ok({ name: 'X', category: 'weapon', weapon_detail: { damage_dice: '1d' } })).toBe(false)
    expect(ok({ name: 'X', category: 'weapon', weapon_detail: { damage_dice: '1d8', damage_type: 'slashing' } })).toBe(true)
  })
  it('accepts a flat damage amount', () => {
    expect(ok({ name: 'X', weapon_detail: { damage_dice: '1' } })).toBe(true)
    expect(ok({ name: 'X', weapon_detail: { damage_dice: '0' } })).toBe(true)
    expect(ok({ name: 'X', weapon_detail: { damage_dice: '1d6+' } })).toBe(false)
  })
  it('rejects unknown weapon_detail keys', () => {
    expect(ok({ name: 'X', weapon_detail: { damage_dice: '1d8', foo: 1 } })).toBe(false)
  })
  it('validates armor_detail', () => {
    expect(
      ok({
        name: 'X',
        armor_detail: {
          category: 'heavy',
          ac_base: 16,
          ac_display: '16',
          ac_add_dexmod: false,
          ac_cap_dexmod: null,
          grants_stealth_disadvantage: true,
          strength_score_required: 13,
        },
      }),
    ).toBe(true)
    expect(ok({ name: 'X', armor_detail: { category: 'plate' } })).toBe(false)
  })
})
