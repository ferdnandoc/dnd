import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { facetsBoon, boonSchema } from './boon'

const templates = (): Record<string, any>[] =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/boon.json'), 'utf8'))

const ok = (v: unknown) => boonSchema.safeParse(v).success
const benefit = { key: 'ember', name: 'Ember', desc: 'x' }
const minimal = () => ({ name: 'Pact', granted_by: 'A spirit', benefits: [benefit] })

describe('boonSchema', () => {
  it('accepts a minimal boon and the template', () => {
    expect(ok(minimal())).toBe(true)
    for (const t of templates()) expect(boonSchema.safeParse(t).success, t.slug).toBe(true)
  })
  it('registers itself with subtype = boon_kind (default other)', () => {
    expect(SCHEMAS.boon).toBe(boonSchema)
    expect(FACETS_OF.boon).toBe(facetsBoon)
    expect(facetsBoon(minimal()).subtype).toBe('other')
    expect(facetsBoon({ ...minimal(), boon_kind: 'fey' }).subtype).toBe('fey')
  })
  it('rejects a boon_kind outside the list', () => {
    expect(ok({ ...minimal(), boon_kind: 'angelic' })).toBe(false)
  })
  it('requires granted_by and at least one benefit', () => {
    expect(ok({ name: 'X', benefits: [benefit] })).toBe(false)
    expect(ok({ name: 'X', granted_by: 'a', benefits: [] })).toBe(false)
    expect(ok({ name: 'X', granted_by: 'a' })).toBe(false)
  })
  it('accepts the optional fields', () => {
    expect(
      ok({
        ...minimal(),
        requirements_md: 'a',
        drawbacks_md: 'b',
        duration: 'Until broken',
        revocation_md: 'c',
        effects: [{ type: 'resistance', damage: 'fire' }],
      }),
    ).toBe(true)
    expect(ok({ ...minimal(), effects: [{ type: 'fireball' }] })).toBe(false)
  })
})
