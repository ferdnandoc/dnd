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
})
