import { describe, expect, it } from 'vitest'
import { COMPENDIUM_EXAMPLE } from '@/lib/compendium'
import { spellSchema } from './spell'

const ok = (v: unknown) => spellSchema.safeParse(v).success

describe('spellSchema', () => {
  it('accepts a minimal record', () => {
    expect(ok({ name: 'Fire Bolt' })).toBe(true)
  })
  it('accepts COMPENDIUM_EXAMPLE', () => {
    expect(ok(COMPENDIUM_EXAMPLE.spell)).toBe(true)
  })
  it('rejects unknown keys', () => {
    expect(ok({ name: 'X', foo: 1 })).toBe(false)
  })
  it('bounds the level from 0 to 9', () => {
    expect(ok({ name: 'X', level: 0 })).toBe(true)
    expect(ok({ name: 'X', level: 9 })).toBe(true)
    expect(ok({ name: 'X', level: 10 })).toBe(false)
    expect(ok({ name: 'X', level: -1 })).toBe(false)
    expect(ok({ name: 'X', level: 1.5 })).toBe(false)
  })
  it('allows material_note only with material', () => {
    expect(ok({ name: 'X', material: false, material_note: 'dust' })).toBe(false)
    expect(ok({ name: 'X', material_note: 'dust' })).toBe(false)
    expect(ok({ name: 'X', material: true, material_note: 'dust' })).toBe(true)
    expect(ok({ name: 'X', material: false, material_note: null })).toBe(true)
    expect(ok({ name: 'X', material: false, material_note: '' })).toBe(true)
  })

  describe('structured data', () => {
    const withData = (data: unknown) => ({ name: 'Fireball', level: 3, data })
    it('accepts the full structured block', () => {
      expect(
        ok(
          withData({
            area: { shape: 'sphere', size_ft: 20 },
            save_ability: 'dex',
            attack: 'ranged',
            damage: [{ dice: '8d6', type: 'fire' }],
            scaling: { kind: 'slot', dice: '1d6' },
          }),
        ),
      ).toBe(true)
    })
    it('keeps accepting any other key of data and an empty data', () => {
      expect(ok(withData({}))).toBe(true)
      expect(ok(withData({ note: 'x', seed_key: { a: 1 } }))).toBe(true)
      expect(ok({ name: 'X' })).toBe(true)
    })
    it('rejects scaling.kind level and accepts cantrip and slot', () => {
      expect(ok(withData({ scaling: { kind: 'level', dice: '1d6' } }))).toBe(false)
      expect(ok(withData({ scaling: { kind: 'cantrip', dice: '1d10' } }))).toBe(true)
      expect(ok(withData({ scaling: { kind: 'slot', dice: 'lots' } }))).toBe(false)
    })
    it('validates area, save_ability, attack and damage', () => {
      expect(ok(withData({ area: { shape: 'blob', size_ft: 20 } }))).toBe(false)
      expect(ok(withData({ area: { shape: 'cone' } }))).toBe(false)
      expect(ok(withData({ area: { shape: 'cone', size_ft: -5 } }))).toBe(false)
      expect(ok(withData({ save_ability: 'luck' }))).toBe(false)
      expect(ok(withData({ attack: 'thrown' }))).toBe(false)
      expect(ok(withData({ attack: 'melee' }))).toBe(true)
      expect(ok(withData({ damage: [{ dice: '8d6' }] }))).toBe(false)
      expect(ok(withData({ damage: [{ dice: '8x6', type: 'fire' }] }))).toBe(false)
    })
    it('data must still be an object', () => {
      expect(ok(withData('x'))).toBe(false)
      expect(ok(withData([1]))).toBe(false)
    })
  })
})
