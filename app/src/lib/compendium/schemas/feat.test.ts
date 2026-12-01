import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { facetsFeat, featSchema } from './feat'

const template = (): Record<string, any> =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/feat.json'), 'utf8'))[0]

const ok = (v: unknown) => featSchema.safeParse(v).success
const minimal = () => ({
  name: 'Alert',
  feat_category: 'origin',
  benefits: [{ key: 'initiative', name: 'Initiative', desc: 'x' }],
})

describe('featSchema', () => {
  it('accepts a minimal feat', () => {
    expect(ok(minimal())).toBe(true)
  })
  it('accepts the full template', () => {
    expect(featSchema.safeParse(template()).success).toBe(true)
  })
  it('registers itself', () => {
    expect(SCHEMAS.feat).toBe(featSchema)
    expect(FACETS_OF.feat).toBe(facetsFeat)
  })
  it('derives subtype from feat_category and level from the rule', () => {
    expect(facetsFeat({ feat_category: 'general', prerequisite_rule: { level: 4 } })).toEqual({
      subtype: 'general',
      parent_slug: null,
      level: 4,
      rarity: null,
    })
    expect(facetsFeat(minimal())).toEqual({ subtype: 'origin', parent_slug: null, level: null, rarity: null })
  })
  it('rejects feat_category heroic', () => {
    expect(ok({ ...minimal(), feat_category: 'heroic' })).toBe(false)
  })
  it('allows only general feats in 2014', () => {
    expect(ok({ ...minimal(), edition: '2014', feat_category: 'general' })).toBe(true)
    expect(ok({ ...minimal(), edition: '2014', feat_category: 'origin' })).toBe(false)
  })
  it('requires non empty ASI options when present', () => {
    expect(ok({ ...minimal(), ability_score_increase: { options: ['str', 'dex'], amount: 1, max: 20 } })).toBe(true)
    expect(ok({ ...minimal(), ability_score_increase: { options: [] } })).toBe(false)
  })
  it('validates the prerequisite rule', () => {
    expect(ok({ ...minimal(), prerequisite_rule: { level: 4, abilities: { str: 13 }, feats: ['alert'] } })).toBe(true)
    expect(ok({ ...minimal(), prerequisite_rule: { level: 21 } })).toBe(false)
    expect(ok({ ...minimal(), prerequisite_rule: { abilities: { luck: 13 } } })).toBe(false)
  })
  it('requires at least one benefit', () => {
    expect(ok({ ...minimal(), benefits: [] })).toBe(false)
  })
})
