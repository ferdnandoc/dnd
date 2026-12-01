import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { facetsSubclass, subclassSchema } from './subclass'

const template = (): Record<string, any> =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/subclass.json'), 'utf8'))[0]

const ok = (v: unknown) => subclassSchema.safeParse(v).success
const minimal = () => ({
  name: 'Champion',
  class_slug: 'fighter',
  features: [{ key: 'improved-critical', name: 'Improved Critical', level: 3, desc: 'x' }],
})

describe('subclassSchema', () => {
  it('accepts a minimal subclass', () => {
    expect(ok(minimal())).toBe(true)
  })
  it('accepts the full template', () => {
    expect(subclassSchema.safeParse(template()).success).toBe(true)
  })
  it('registers itself and sends class_slug to parent_slug', () => {
    expect(SCHEMAS.subclass).toBe(subclassSchema)
    expect(FACETS_OF.subclass).toBe(facetsSubclass)
    expect(facetsSubclass(template())).toEqual({ subtype: null, parent_slug: 'fighter', level: null, rarity: null })
  })
  it('rejects a subclass without class_slug', () => {
    const { class_slug: _c, ...rest } = minimal()
    expect(ok(rest)).toBe(false)
  })
  it('requires a level on each feature', () => {
    expect(ok({ ...minimal(), features: [{ key: 'a', name: 'A', desc: 'x' }] })).toBe(false)
  })
  it('rejects granted spells with an empty list', () => {
    expect(ok({ ...minimal(), granted_spells: [{ level: 3, spell_slugs: [] }] })).toBe(false)
    expect(ok({ ...minimal(), granted_spells: [{ level: 3, spell_slugs: ['shield'] }] })).toBe(true)
  })
})
