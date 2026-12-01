import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { facetsItemProperty, itemPropertySchema } from './item-property'

const templates = (): Record<string, any>[] =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/item-property.json'), 'utf8'))

const ok = (v: unknown) => itemPropertySchema.safeParse(v).success
const minimal = () => ({ name: 'Topple', property_kind: 'mastery', rules_md: 'Knock prone.' })

describe('itemPropertySchema', () => {
  it('accepts a minimal property and the template', () => {
    expect(ok(minimal())).toBe(true)
    for (const t of templates()) expect(itemPropertySchema.safeParse(t).success, t.slug).toBe(true)
  })
  it('registers itself with subtype = property_kind', () => {
    expect(SCHEMAS['item-property']).toBe(itemPropertySchema)
    expect(FACETS_OF['item-property']).toBe(facetsItemProperty)
    expect(facetsItemProperty(minimal())).toEqual({ subtype: 'mastery', parent_slug: null, level: null, rarity: null })
  })
  it('rejects property_kind outside the list and missing rules_md', () => {
    expect(ok({ ...minimal(), property_kind: 'trait' })).toBe(false)
    expect(ok({ name: 'X', property_kind: 'property' })).toBe(false)
  })
  it('rejects unknown keys but allows extra', () => {
    expect(ok({ ...minimal(), foo: 1 })).toBe(false)
    expect(ok({ ...minimal(), extra: { applies_to: ['greataxe'] } })).toBe(true)
  })
})
