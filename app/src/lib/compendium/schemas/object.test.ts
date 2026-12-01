import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { facetsObject, objectSchema } from './object'

const templates = (): Record<string, any>[] =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/object.json'), 'utf8'))

const ok = (v: unknown) => objectSchema.safeParse(v).success
const minimal = () => ({ name: 'Door', object_size: 'large', armor_class: 15, hit_points: 18 })

describe('objectSchema', () => {
  it('accepts a minimal object and the template', () => {
    expect(ok(minimal())).toBe(true)
    for (const t of templates()) expect(objectSchema.safeParse(t).success, t.slug).toBe(true)
  })
  it('registers itself with subtype = object_kind (default object)', () => {
    expect(SCHEMAS.object).toBe(objectSchema)
    expect(FACETS_OF.object).toBe(facetsObject)
    expect(facetsObject(minimal())).toEqual({ subtype: 'object', parent_slug: null, level: null, rarity: null })
    expect(facetsObject({ ...minimal(), object_kind: 'siege-equipment' }).subtype).toBe('siege-equipment')
  })
  it('rejects object_size colossal', () => {
    expect(ok({ ...minimal(), object_size: 'colossal' })).toBe(false)
  })
  it('accepts every real size', () => {
    for (const s of ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan']) expect(ok({ ...minimal(), object_size: s })).toBe(true)
  })
  it('hit_points is a number or dice with an average', () => {
    expect(ok({ ...minimal(), hit_points: { dice: '5d10', average: 27 } })).toBe(true)
    expect(ok({ ...minimal(), hit_points: { dice: 'lots', average: 27 } })).toBe(false)
    expect(ok({ ...minimal(), hit_points: { dice: '5d10' } })).toBe(false)
    expect(ok({ ...minimal(), hit_points: -1 })).toBe(false)
  })
  it('requires size, armor class and hit points', () => {
    for (const k of ['object_size', 'armor_class', 'hit_points']) {
      const m: Record<string, unknown> = minimal()
      delete m[k]
      expect(ok(m), k).toBe(false)
    }
  })
  it('uses the monster action format', () => {
    const action = { name: 'Bolt', desc: 'x', kind: 'attack', attack_bonus: 6, damage: [{ dice: '3d10', type: 'piercing' }] }
    expect(ok({ ...minimal(), actions: [action] })).toBe(true)
    expect(ok({ ...minimal(), actions: [{ ...action, kind: 'shoot' }] })).toBe(false)
  })
  it('validates resilience and object_kind', () => {
    expect(ok({ ...minimal(), resilience: 'fragile', object_kind: 'furniture' })).toBe(true)
    expect(ok({ ...minimal(), resilience: 'sturdy' })).toBe(false)
    expect(ok({ ...minimal(), object_kind: 'creature' })).toBe(false)
  })
})
