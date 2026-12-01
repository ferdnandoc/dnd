import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { facetsDeity, deitySchema } from './deity'

const templates = (): Record<string, any>[] =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/deity.json'), 'utf8'))

const ok = (v: unknown) => deitySchema.safeParse(v).success
const minimal = () => ({ name: 'Ilvara', pantheon: 'Tidewatch', alignment: 'neutral good', domains: ['life'] })

describe('deitySchema', () => {
  it('accepts a minimal deity and the template', () => {
    expect(ok(minimal())).toBe(true)
    for (const t of templates()) expect(deitySchema.safeParse(t).success, t.slug).toBe(true)
  })
  it('registers itself with the pantheon as subtype', () => {
    expect(SCHEMAS.deity).toBe(deitySchema)
    expect(FACETS_OF.deity).toBe(facetsDeity)
    expect(facetsDeity(minimal())).toEqual({ subtype: 'tidewatch', parent_slug: null, level: null, rarity: null })
  })
  it('normalizes the pantheon for the facet column', () => {
    expect(facetsDeity({ ...minimal(), pantheon: 'The Old Gods of Mornhaven!' }).subtype).toBe('the-old-gods-of-mornhaven')
    expect(facetsDeity({ ...minimal(), pantheon: 'Cámara  Ñandú' }).subtype).toBe('camara-nandu')
    const long = facetsDeity({ ...minimal(), pantheon: 'a'.repeat(30) + ' ' + 'b'.repeat(30) }).subtype!
    expect(long.length).toBeLessThanOrEqual(40)
    expect(long).toMatch(/^[a-z0-9-]{1,40}$/)
    expect(facetsDeity({ ...minimal(), pantheon: '!!!' }).subtype).toBeNull()
  })
  it('rejects a deity without pantheon', () => {
    const { pantheon: _p, ...rest } = minimal()
    expect(ok(rest)).toBe(false)
    expect(ok({ ...minimal(), pantheon: '' })).toBe(false)
  })
  it('requires alignment and at least one domain', () => {
    const { alignment: _a, ...noAlign } = minimal()
    expect(ok(noAlign)).toBe(false)
    expect(ok({ ...minimal(), domains: [] })).toBe(false)
  })
  it('validates rank and optional fields', () => {
    expect(ok({ ...minimal(), rank: 'quasi', symbol: 'x', province: 'y', titles: ['A'], worshipers: 'z', holy_days: 'w' })).toBe(true)
    expect(ok({ ...minimal(), rank: 'supreme' })).toBe(false)
    expect(ok({ ...minimal(), foo: 1 })).toBe(false)
  })
})
