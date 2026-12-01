import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { classOptionSchema, facetsClassOption } from './class-option'

const template = (): Record<string, any> =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/class-option.json'), 'utf8'))[0]

const ok = (v: unknown) => classOptionSchema.safeParse(v).success
const minimal = () => ({
  name: 'Quickened Spell',
  option_kind: 'metamagic',
  class_slugs: ['sorcerer'],
  benefits: [{ key: 'quickened', name: 'Quickened Spell', desc: 'x' }],
})

describe('classOptionSchema', () => {
  it('accepts a minimal option', () => {
    expect(ok(minimal())).toBe(true)
  })
  it('accepts the full template', () => {
    expect(classOptionSchema.safeParse(template()).success).toBe(true)
  })
  it('registers itself', () => {
    expect(SCHEMAS['class-option']).toBe(classOptionSchema)
    expect(FACETS_OF['class-option']).toBe(facetsClassOption)
  })
  it('rejects an option without class_slugs', () => {
    const { class_slugs: _c, ...rest } = minimal()
    expect(ok(rest)).toBe(false)
    expect(ok({ ...minimal(), class_slugs: [] })).toBe(false)
  })
  it('derives subtype and level', () => {
    expect(facetsClassOption({ ...minimal(), prerequisite_rule: { level: 2 } })).toEqual({
      subtype: 'metamagic',
      parent_slug: null,
      level: 2,
      rarity: null,
    })
    expect(facetsClassOption({ ...minimal(), prerequisite_rule: { class_level: 5 } }).level).toBe(5)
    expect(facetsClassOption(minimal()).level).toBeNull()
  })
  it('validates the cost resource', () => {
    expect(ok({ ...minimal(), cost: { resource: 'sorcery-points', amount: 2 } })).toBe(true)
    expect(ok({ ...minimal(), cost: { resource: 'mana', amount: 2 } })).toBe(false)
  })
  it('rejects option_kind spell', () => {
    expect(ok({ ...minimal(), option_kind: 'spell' })).toBe(false)
  })
})
