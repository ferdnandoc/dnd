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
    expect(ok({ name: 'X', category: 'wondrous-item', rarity: 'very-rare' })).toBe(true)
    expect(ok({ name: 'X', category: 'wondrous-item', rarity: 'very rare' })).toBe(false)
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

  describe('structured weapon and magic fields', () => {
    const magic = (m: unknown, extra: Record<string, unknown> = {}) => ({
      name: 'Wand',
      category: 'wand',
      rarity: 'rare',
      data: { magic: m },
      ...extra,
    })
    it('accepts the full magic block', () => {
      expect(
        ok(
          magic({
            bonus: 2,
            charges: { max: 7, recharge: 'dawn', recharge_dice: '1d6+1' },
            attunement_requirement: 'by a spellcaster',
            spells: [{ slug: 'fireball', charges: 3, level: 3 }],
            cursed: false,
            sentient: false,
            variant_of: 'srd_weapon-plus-1',
            consumable: false,
          }),
        ),
      ).toBe(true)
    })
    it('rejects data.magic.bonus 4 and accepts 1, 2 and 3', () => {
      expect(ok(magic({ bonus: 4 }))).toBe(false)
      expect(ok(magic({ bonus: 0 }))).toBe(false)
      for (const b of [1, 2, 3]) expect(ok(magic({ bonus: b })), String(b)).toBe(true)
    })
    it('rejects charges.recharge weekly', () => {
      expect(ok(magic({ charges: { max: 3, recharge: 'weekly' } }))).toBe(false)
      for (const r of ['dawn', 'dusk', 'short', 'long', 'none']) expect(ok(magic({ charges: { max: 3, recharge: r } })), r).toBe(true)
      expect(ok(magic({ charges: { max: 0, recharge: 'dawn' } }))).toBe(false)
    })
    it('rejects unknown magic keys and bad spell slugs', () => {
      expect(ok(magic({ glow: true }))).toBe(false)
      expect(ok(magic({ spells: [{ slug: 'Bad Slug' }] }))).toBe(false)
      expect(ok(magic({ variant_of: 'Bad Slug' }))).toBe(false)
    })
    it('keeps accepting other keys of data', () => {
      expect(ok({ name: 'X', data: { note: 'x' } })).toBe(true)
      expect(ok({ name: 'X', data: {} })).toBe(true)
    })
    it('validates data.tool', () => {
      expect(ok({ name: 'Thieves Tools', category: 'tools', data: { tool: { ability: 'dex', utilize_md: 'Pick a lock.', craft: ['srd_lock'] } } })).toBe(true)
      expect(ok({ name: 'T', category: 'tools', data: { tool: { ability: 'luck' } } })).toBe(false)
      expect(ok({ name: 'T', category: 'tools', data: { tool: { craft: ['Bad Slug'] } } })).toBe(false)
      expect(ok({ name: 'T', category: 'tools', data: { tool: { foo: 1 } } })).toBe(false)
    })
    it('weapon mastery is a slug and range is normal and long', () => {
      expect(ok({ name: 'X', category: 'weapon', weapon_detail: { mastery: 'cleave' } })).toBe(true)
      expect(ok({ name: 'X', category: 'weapon', weapon_detail: { mastery: null } })).toBe(true)
      expect(ok({ name: 'X', category: 'weapon', weapon_detail: { mastery: 'Not A Slug' } })).toBe(false)
      expect(ok({ name: 'X', category: 'weapon', weapon_detail: { range: { normal: 80, long: 320 } } })).toBe(true)
      expect(ok({ name: 'X', category: 'weapon', weapon_detail: { range: { normal: 80 } } })).toBe(true)
      expect(ok({ name: 'X', category: 'weapon', weapon_detail: { range: { long: 320 } } })).toBe(false)
      expect(ok({ name: 'X', category: 'weapon', weapon_detail: { range: null } })).toBe(true)
    })
    it('a rarity needs a magical category, weapon, armor or gear with magic versions', () => {
      for (const c of ['wondrous-item', 'potion', 'ring', 'rod', 'scroll', 'staff', 'wand', 'weapon', 'armor', 'shield', 'tools', 'spellcasting-focus', 'ammunition']) {
        expect(ok({ name: 'X', category: c, rarity: 'rare' }), c).toBe(true)
      }
      expect(ok({ name: 'X', category: 'adventuring-gear', rarity: 'rare' })).toBe(false)
      expect(ok({ name: 'X', category: 'gear', rarity: 'common' })).toBe(false)
      expect(ok({ name: 'X', rarity: 'rare' })).toBe(false)
      expect(ok({ name: 'X', category: null, rarity: 'rare' })).toBe(false)
    })
    it('no rarity needs no category', () => {
      expect(ok({ name: 'X', category: 'adventuring-gear', rarity: null })).toBe(true)
      expect(ok({ name: 'X', rarity: null })).toBe(true)
      expect(ok({ name: 'X' })).toBe(true)
    })
  })
})
