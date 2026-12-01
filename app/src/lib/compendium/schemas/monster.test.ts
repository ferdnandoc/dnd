import { describe, expect, it } from 'vitest'
import { COMPENDIUM_EXAMPLE } from '@/lib/compendium'
import { actionSchema, monsterSchema } from './monster'

const minimal = { name: 'Goblin' }
const ok = (v: unknown) => monsterSchema.safeParse(v).success

describe('monsterSchema', () => {
  it('accepts a minimal record', () => {
    expect(ok(minimal)).toBe(true)
  })

  it('accepts COMPENDIUM_EXAMPLE', () => {
    expect(ok(COMPENDIUM_EXAMPLE.monster)).toBe(true)
  })

  it('rejects unknown keys', () => {
    expect(ok({ ...minimal, foo: 1 })).toBe(false)
  })

  it('accepts a kind key for parser compatibility', () => {
    expect(ok({ ...minimal, kind: 'monster' })).toBe(true)
  })

  it('rejects a size outside the list', () => {
    expect(ok({ ...minimal, size: 'colossal' })).toBe(false)
    expect(ok({ ...minimal, size: 'tiny' })).toBe(true)
  })

  it('rejects challenge rating text and decimal that disagree', () => {
    expect(ok({ ...minimal, challenge_rating: '1/4', challenge_rating_decimal: 0.5 })).toBe(false)
    expect(ok({ ...minimal, challenge_rating: '1/4', challenge_rating_decimal: 0.25 })).toBe(true)
    expect(ok({ ...minimal, challenge_rating: '10', challenge_rating_decimal: 10 })).toBe(true)
    expect(ok({ ...minimal, challenge_rating: '1/8', challenge_rating_decimal: 0.125 })).toBe(true)
  })

  it('rejects an invalid challenge rating text', () => {
    expect(ok({ ...minimal, challenge_rating: '1/3' })).toBe(false)
    expect(ok({ ...minimal, challenge_rating: '31' })).toBe(false)
  })

  it('requires passive_perception when senses exists', () => {
    expect(ok({ ...minimal, senses: { darkvision: 60 } })).toBe(false)
    expect(ok({ ...minimal, senses: { darkvision: 60, passive_perception: 9 } })).toBe(true)
  })

  it('bounds numbers', () => {
    expect(ok({ ...minimal, hit_points: 10001 })).toBe(false)
    expect(ok({ ...minimal, armor_class: 51 })).toBe(false)
    expect(ok({ ...minimal, str_score: 0 })).toBe(false)
    expect(ok({ ...minimal, str_score: 31 })).toBe(false)
    expect(ok({ ...minimal, str_score: 30 })).toBe(true)
  })

  it('rejects unknown ability and skill keys', () => {
    expect(ok({ ...minimal, saving_throws: { luck: 2 } })).toBe(false)
    expect(ok({ ...minimal, skills: { animal_handling: 2 } })).toBe(true)
    expect(ok({ ...minimal, skills: { 'animal-handling': 2 } })).toBe(false)
  })

  it('treats hover as a flag and rejects unknown speed modes', () => {
    expect(ok({ ...minimal, speed: { walk: 0, fly: 30, hover: true } })).toBe(true)
    expect(ok({ ...minimal, speed: { walk: 30, hover: 30 } })).toBe(false)
    expect(ok({ ...minimal, speed: { teleport: 30 } })).toBe(false)
  })

  it('accepts structured actions', () => {
    expect(
      ok({
        ...minimal,
        actions: [
          {
            name: 'Shortbow',
            desc: 'd',
            kind: 'attack',
            attack_type: 'ranged',
            attack_bonus: 4,
            range_ft: { normal: 80, long: 320 },
            damage: [{ dice: '1d6+2', type: 'piercing' }],
          },
        ],
      }),
    ).toBe(true)
  })
})

describe('actionSchema', () => {
  it('rejects unknown keys and bad enums', () => {
    expect(actionSchema.safeParse({ name: 'a', desc: 'b', foo: 1 }).success).toBe(false)
    expect(actionSchema.safeParse({ name: 'a', desc: 'b', kind: 'magic' }).success).toBe(false)
    expect(actionSchema.safeParse({ name: 'a', desc: 'b', on_success: 'full' }).success).toBe(false)
    expect(actionSchema.safeParse({ name: 'a', desc: 'b', damage: [{ dice: '1d', type: 'fire' }] }).success).toBe(false)
  })
})
