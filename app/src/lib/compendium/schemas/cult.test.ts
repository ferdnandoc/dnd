import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { facetsCult, cultSchema } from './cult'

const templates = (): Record<string, any>[] =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/cult.json'), 'utf8'))

const ok = (v: unknown) => cultSchema.safeParse(v).success
const minimal = () => ({ name: 'Order', goals_md: 'Rule.', typical_members: 'Smugglers' })

describe('cultSchema', () => {
  it('accepts a minimal cult and the template', () => {
    expect(ok(minimal())).toBe(true)
    for (const t of templates()) expect(cultSchema.safeParse(t).success, t.slug).toBe(true)
  })
  it('registers itself with subtype = cult_kind (default other)', () => {
    expect(SCHEMAS.cult).toBe(cultSchema)
    expect(FACETS_OF.cult).toBe(facetsCult)
    expect(facetsCult(minimal())).toEqual({ subtype: 'other', parent_slug: null, level: null, rarity: null })
    expect(facetsCult({ ...minimal(), cult_kind: 'demonic' }).subtype).toBe('demonic')
  })
  it('requires goals_md and typical_members', () => {
    expect(ok({ name: 'X', typical_members: 'a' })).toBe(false)
    expect(ok({ name: 'X', goals_md: 'a' })).toBe(false)
  })
  it('validates cult_kind, ranks and slugs', () => {
    expect(ok({ ...minimal(), cult_kind: 'elemental' })).toBe(true)
    expect(ok({ ...minimal(), cult_kind: 'angelic' })).toBe(false)
    expect(ok({ ...minimal(), ranks: [{ name: 'Wick', desc: 'x' }] })).toBe(true)
    expect(ok({ ...minimal(), ranks: [{ name: 'Wick' }] })).toBe(false)
    expect(ok({ ...minimal(), deity_slug: 'homebrew_x', hooks_table: 'homebrew_t', boon_slugs: ['homebrew_b'] })).toBe(true)
    expect(ok({ ...minimal(), boon_slugs: ['Bad Slug'] })).toBe(false)
  })
})
