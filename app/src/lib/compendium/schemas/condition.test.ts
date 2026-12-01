import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { conditionSchema, facetsCondition } from './condition'

const templates = (): Record<string, any>[] =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/condition.json'), 'utf8'))

const ok = (v: unknown) => conditionSchema.safeParse(v).success
const minimal = () => ({ slug: 'blinded', name: 'Blinded', condition_key: 'blinded', rules_md: 'You cannot see.' })

describe('conditionSchema', () => {
  it('accepts a minimal condition', () => {
    expect(ok(minimal())).toBe(true)
  })
  it('accepts every record of the template', () => {
    for (const t of templates()) expect(conditionSchema.safeParse(t).success, t.slug).toBe(true)
  })
  it('registers itself with subtype condition by default', () => {
    expect(SCHEMAS.condition).toBe(conditionSchema)
    expect(FACETS_OF.condition).toBe(facetsCondition)
    expect(facetsCondition(minimal())).toEqual({ subtype: 'condition', parent_slug: null, level: null, rarity: null })
    expect(facetsCondition({ ...minimal(), condition_kind: 'status' }).subtype).toBe('status')
  })
  it('requires condition_key and rules_md', () => {
    const { condition_key: _k, ...noKey } = minimal()
    const { rules_md: _r, ...noRules } = minimal()
    expect(ok(noKey)).toBe(false)
    expect(ok(noRules)).toBe(false)
  })
  it('condition_key must match the slug (a pack prefix and the 2014 suffix are allowed)', () => {
    expect(ok({ ...minimal(), slug: 'prone' })).toBe(false)
    expect(ok({ ...minimal(), slug: 'bk_blinded' })).toBe(true)
    expect(ok({ ...minimal(), slug: 'blinded-2014' })).toBe(true)
    expect(ok({ ...minimal(), slug: 'sightblinded' })).toBe(false)
    const { slug: _s, ...noSlug } = minimal()
    expect(ok(noSlug)).toBe(true)
  })
  it('levels are only for exhaustion', () => {
    const levels = [{ level: 1, effect: 'x' }]
    expect(ok({ ...minimal(), levels })).toBe(false)
    expect(ok({ slug: 'exhaustion', name: 'Exhaustion', condition_key: 'exhaustion', rules_md: 'x', levels })).toBe(true)
  })
  it('exhaustion levels are 1 to 10 without repeats', () => {
    const ex = (levels: unknown) => ({ slug: 'exhaustion', name: 'E', condition_key: 'exhaustion', rules_md: 'x', levels })
    expect(ok(ex([{ level: 11, effect: 'x' }]))).toBe(false)
    expect(ok(ex([{ level: 1, effect: 'x' }, { level: 1, effect: 'y' }]))).toBe(false)
  })
  it('rejects an unknown kind and unknown keys', () => {
    expect(ok({ ...minimal(), condition_kind: 'curse' })).toBe(false)
    expect(ok({ ...minimal(), foo: 1 })).toBe(false)
  })
  it('accepts effects and an icon', () => {
    expect(ok({ ...minimal(), effects: [{ type: 'note', text: 'x' }], icon: 'blinded', ends_md: 'x' })).toBe(true)
    expect(ok({ ...minimal(), icon: 'Bad Icon' })).toBe(false)
  })
})
