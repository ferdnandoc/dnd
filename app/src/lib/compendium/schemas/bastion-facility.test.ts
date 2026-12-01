import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { facetsBastionFacility, bastionFacilitySchema } from './bastion-facility'

const templates = (): Record<string, any>[] =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/bastion-facility.json'), 'utf8'))

const ok = (v: unknown) => bastionFacilitySchema.safeParse(v).success
const minimal = (): Record<string, any> => ({ name: 'Tower', facility_kind: 'special', level: 5, space: 'roomy', desc_md: 'A tower.' })

describe('bastionFacilitySchema', () => {
  it('accepts a minimal facility and the template', () => {
    expect(ok(minimal())).toBe(true)
    for (const t of templates()) expect(bastionFacilitySchema.safeParse(t).success, t.slug).toBe(true)
  })
  it('registers itself with subtype = facility_kind and level', () => {
    expect(SCHEMAS['bastion-facility']).toBe(bastionFacilitySchema)
    expect(FACETS_OF['bastion-facility']).toBe(facetsBastionFacility)
    expect(facetsBastionFacility(minimal())).toEqual({ subtype: 'special', parent_slug: null, level: 5, rarity: null })
    expect(facetsBastionFacility({ ...minimal(), facility_kind: 'basic', level: 0 }).level).toBe(0)
  })
  it('rejects level 6', () => {
    expect(ok({ ...minimal(), level: 6 })).toBe(false)
  })
  it('accepts the special levels 5, 9, 13 and 17', () => {
    for (const l of [5, 9, 13, 17]) expect(ok({ ...minimal(), level: l }), String(l)).toBe(true)
    expect(ok({ ...minimal(), level: 0 })).toBe(false)
  })
  it('a basic facility has level 0', () => {
    expect(ok({ ...minimal(), facility_kind: 'basic', level: 0 })).toBe(true)
    expect(ok({ ...minimal(), facility_kind: 'basic', level: 5 })).toBe(false)
  })
  it('rejects repeated orders and unknown orders', () => {
    expect(ok({ ...minimal(), orders: ['craft', 'trade'] })).toBe(true)
    expect(ok({ ...minimal(), orders: ['craft', 'craft'] })).toBe(false)
    expect(ok({ ...minimal(), orders: ['pillage'] })).toBe(false)
  })
  it('an order option must belong to one of the listed orders', () => {
    const opt = (order: string) => ({ order, name: 'Opt', desc: 'x', time_days: 7, cost_gp: 10 })
    expect(ok({ ...minimal(), orders: ['craft'], order_options: [opt('craft')] })).toBe(true)
    expect(ok({ ...minimal(), orders: ['craft'], order_options: [opt('trade')] })).toBe(false)
    expect(ok({ ...minimal(), order_options: [opt('trade')] })).toBe(true)
  })
  it('validates space, enlarge, hirelings and benefits', () => {
    expect(ok({ ...minimal(), space: 'huge' })).toBe(false)
    expect(ok({ ...minimal(), enlarge: { to_space: 'vast', cost_gp: 500, time_days: 14 } })).toBe(true)
    expect(ok({ ...minimal(), enlarge: { to_space: 'vast', cost_gp: 500 } })).toBe(false)
    expect(ok({ ...minimal(), hirelings: -1 })).toBe(false)
    expect(ok({ ...minimal(), benefits: [{ key: 'a', name: 'A', desc: 'x' }] })).toBe(true)
  })
  it('requires desc_md', () => {
    const { desc_md: _d, ...rest } = minimal()
    expect(ok(rest)).toBe(false)
  })
})
